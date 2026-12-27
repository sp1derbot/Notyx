use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

/// Ficha de una nota en la lista. El contenido vive aparte, en `<id>.notyx`.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Note {
    pub id: String,
    pub name: String,
    /// El usuario eligió el nombre: deja de seguir al texto de la nota.
    #[serde(default)]
    pub custom: bool,
    /// Milisegundos desde 1970.
    pub edited: u64,
    /// En la papelera.
    #[serde(default)]
    pub deleted: bool,
    /// Cuándo entró en la papelera; 0 si no está o si la eliminó una versión sin papelera.
    #[serde(default)]
    pub deleted_at: u64,
    /// Siempre arriba en la lista.
    #[serde(default)]
    pub pinned: bool,
    /// Carpeta en la que está, o ninguna.
    #[serde(default)]
    pub folder: Option<String>,
}

/// Carpeta de la lista. Solo ordena: los archivos de las notas no se mueven.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Folder {
    pub id: String,
    pub name: String,
}

#[derive(Serialize, Deserialize, Default)]
struct Index {
    active: Option<String>,
    notes: Vec<Note>,
    #[serde(default)]
    folders: Vec<Folder>,
}

/// Lo que dura una nota en la papelera: 30 días.
const KEEP: u64 = 30 * 24 * 60 * 60 * 1000;

/// Carpeta de notas. El índice evita leer todas las notas, imágenes incluidas, para listarlas.
pub struct Library {
    dir: PathBuf,
    index: Index,
}

/// Borrador de las versiones 0.1 y 0.2, cuando solo había un tablero.
#[derive(Deserialize)]
struct OldDraft {
    path: Option<PathBuf>,
    contents: String,
}

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

/// Escribe en un archivo temporal y lo renombra: un corte nunca deja el original a medias.
pub fn write_atomic(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let mut tmp = path.as_os_str().to_owned();
    tmp.push(".tmp");
    let tmp = PathBuf::from(tmp);
    let result = (|| {
        let mut file = fs::File::create(&tmp)?;
        file.write_all(bytes)?;
        file.sync_all()?;
        drop(file);
        fs::rename(&tmp, path)
    })();
    if result.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    result
}

fn read_optional(file: &Path) -> io::Result<Option<Vec<u8>>> {
    match fs::read(file) {
        Ok(b) => Ok(Some(b)),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

fn set_aside(file: &Path) -> io::Result<()> {
    let stem = file.file_stem().unwrap_or_default().to_string_lossy();
    fs::rename(file, file.with_file_name(format!("{stem}-danado-{}.json", now())))
}

impl Library {
    /// Abre la carpeta, borra lo que lleve 30 días en la papelera y recupera
    /// las notas que falten en el índice.
    pub fn open(dir: PathBuf) -> io::Result<Self> {
        fs::create_dir_all(&dir)?;
        let file = dir.join("indice.json");
        let index = match read_optional(&file)? {
            None => Index::default(),
            Some(bytes) => match serde_json::from_slice(&bytes) {
                Ok(i) => i,
                Err(_) => {
                    set_aside(&file)?;
                    Index::default()
                }
            },
        };
        let mut lib = Self { dir, index };
        let dir = lib.dir.clone();
        let today = now();
        lib.index.notes.retain_mut(|n| {
            let path = dir.join(format!("{}.notyx", n.id));
            if n.deleted && n.deleted_at == 0 {
                n.deleted_at = today;
            }
            if n.deleted && today.saturating_sub(n.deleted_at) >= KEEP {
                return fs::remove_file(&path).is_err() && path.exists();
            }
            path.exists()
        });
        let Index { notes, folders, .. } = &mut lib.index;
        for n in notes {
            n.folder.take_if(|id| !folders.iter().any(|f| f.id == *id));
        }
        for entry in fs::read_dir(&dir)? {
            let entry = entry?;
            let path = entry.path();
            if path.extension().is_none_or(|e| e != "notyx") {
                continue;
            }
            let id = path.file_stem().unwrap_or_default().to_string_lossy().into_owned();
            if lib.index.notes.iter().any(|n| n.id == id) {
                continue;
            }
            let edited = entry
                .metadata()?
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_millis() as u64)
                .unwrap_or_else(now);
            let name = "Recovered note".into();
            lib.index.notes.push(Note { id, name, custom: false, edited, deleted: false, deleted_at: 0, pinned: false, folder: None });
        }
        lib.write_index()?;
        Ok(lib)
    }

    /// Convierte el borrador de versiones anteriores en una nota. El archivo se conserva con otro nombre.
    pub fn import_old_draft(&mut self, file: &Path) -> io::Result<()> {
        let Some(bytes) = read_optional(file)? else { return Ok(()) };
        let Ok(draft) = serde_json::from_slice::<OldDraft>(&bytes) else { return set_aside(file) };
        let empty = serde_json::from_str::<serde_json::Value>(&draft.contents)
            .is_ok_and(|v| v["items"].as_array().is_some_and(|i| i.is_empty()));
        if !empty {
            let name = draft
                .path
                .as_deref()
                .and_then(Path::file_stem)
                .map(|s| s.to_string_lossy().into_owned());
            self.create(&draft.contents, name)?;
        }
        fs::rename(file, file.with_file_name("borrador-importado.json"))
    }

    pub fn notes(&self) -> Vec<Note> {
        self.index.notes.iter().filter(|n| !n.deleted).cloned().collect()
    }

    pub fn trash(&self) -> Vec<Note> {
        self.index.notes.iter().filter(|n| n.deleted).cloned().collect()
    }

    pub fn folders(&self) -> Vec<Folder> {
        self.index.folders.clone()
    }

    fn find_folder(&mut self, id: &str) -> io::Result<&mut Folder> {
        let gone = || io::Error::new(io::ErrorKind::NotFound, "La carpeta ya no existe.");
        self.index.folders.iter_mut().find(|f| f.id == id).ok_or_else(gone)
    }

    pub fn create_folder(&mut self, name: String) -> io::Result<Folder> {
        let mut stamp = now();
        while self.index.folders.iter().any(|f| f.id == format!("{stamp:x}")) {
            stamp += 1;
        }
        let folder = Folder { id: format!("{stamp:x}"), name };
        self.index.folders.push(folder.clone());
        if let Err(e) = self.write_index() {
            self.index.folders.pop();
            return Err(e);
        }
        Ok(folder)
    }

    pub fn rename_folder(&mut self, id: &str, name: String) -> io::Result<Folder> {
        let folder = self.find_folder(id)?;
        let before = std::mem::replace(&mut folder.name, name);
        let after = folder.clone();
        if let Err(e) = self.write_index() {
            self.find_folder(id)?.name = before;
            return Err(e);
        }
        Ok(after)
    }

    /// Quita la carpeta. Sus notas se conservan, sueltas en la lista.
    pub fn delete_folder(&mut self, id: &str) -> io::Result<()> {
        self.find_folder(id)?;
        let before = (self.index.folders.clone(), self.index.notes.clone());
        self.index.folders.retain(|f| f.id != id);
        for n in &mut self.index.notes {
            n.folder.take_if(|f| f == id);
        }
        self.write_index().inspect_err(|_| (self.index.folders, self.index.notes) = before)
    }

    pub fn set_folder(&mut self, id: &str, folder: Option<String>) -> io::Result<Note> {
        if let Some(f) = &folder {
            self.find_folder(f)?;
        }
        self.change(id, |n| n.folder = folder)
    }

    pub fn active(&self) -> Option<String> {
        self.index.active.clone()
    }

    /// Solo se aceptan identificadores del índice, así que nunca se sale de la carpeta.
    fn find(&mut self, id: &str) -> io::Result<&mut Note> {
        self.index
            .notes
            .iter_mut()
            .find(|n| n.id == id)
            .ok_or_else(|| io::Error::new(io::ErrorKind::NotFound, "La nota ya no existe."))
    }

    fn file(&self, id: &str) -> PathBuf {
        self.dir.join(format!("{id}.notyx"))
    }

    fn write_index(&self) -> io::Result<()> {
        write_atomic(&self.dir.join("indice.json"), &serde_json::to_vec(&self.index)?)
    }

    fn change(&mut self, id: &str, f: impl FnOnce(&mut Note)) -> io::Result<Note> {
        let note = self.find(id)?;
        let before = note.clone();
        f(note);
        let after = note.clone();
        if after != before {
            if let Err(e) = self.write_index() {
                *self.find(id)? = before;
                return Err(e);
            }
        }
        Ok(after)
    }

    pub fn read(&mut self, id: &str) -> io::Result<String> {
        self.find(id)?;
        fs::read_to_string(self.file(id))
    }

    pub fn create(&mut self, contents: &str, name: Option<String>) -> io::Result<Note> {
        let mut stamp = now();
        while self.file(&format!("{stamp:x}")).exists() {
            stamp += 1;
        }
        let id = format!("{stamp:x}");
        write_atomic(&self.file(&id), contents.as_bytes())?;
        let custom = name.is_some();
        let note = Note { id: id.clone(), name: name.unwrap_or_default(), custom, edited: now(), deleted: false, deleted_at: 0, pinned: false, folder: None };
        self.index.notes.push(note.clone());
        self.index.active = Some(id);
        self.write_index()?;
        Ok(note)
    }

    /// `touched` es falso si solo cambió la vista: entonces la fecha no se mueve.
    pub fn save(&mut self, id: &str, contents: &str, title: String, touched: bool) -> io::Result<Note> {
        self.find(id)?;
        write_atomic(&self.file(id), contents.as_bytes())?;
        self.change(id, |n| {
            if touched {
                n.edited = now();
            }
            if !n.custom {
                n.name = title;
            }
        })
    }

    pub fn rename(&mut self, id: &str, name: String) -> io::Result<Note> {
        self.change(id, |n| {
            n.name = name;
            n.custom = true;
        })
    }

    pub fn set_pinned(&mut self, id: &str, pinned: bool) -> io::Result<Note> {
        self.change(id, |n| n.pinned = pinned)
    }

    pub fn set_deleted(&mut self, id: &str, deleted: bool) -> io::Result<Note> {
        self.change(id, |n| {
            n.deleted = deleted;
            n.deleted_at = if deleted { now() } else { 0 };
        })
    }

    /// Borra del todo una nota. Solo si ya está en la papelera.
    pub fn purge(&mut self, id: &str) -> io::Result<()> {
        if !self.find(id)?.deleted {
            return Err(io::Error::new(io::ErrorKind::InvalidInput, "La nota no está en la papelera."));
        }
        match fs::remove_file(self.file(id)) {
            Err(e) if e.kind() != io::ErrorKind::NotFound => return Err(e),
            _ => self.index.notes.retain(|n| n.id != id),
        }
        self.write_index()
    }

    pub fn set_active(&mut self, id: &str) -> io::Result<()> {
        self.find(id)?;
        self.index.active = Some(id.into());
        self.write_index()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn library() -> (tempfile::TempDir, Library) {
        let dir = tempfile::tempdir().unwrap();
        let lib = Library::open(dir.path().join("notas")).unwrap();
        (dir, lib)
    }
    fn reopen(lib: &Library) -> Library {
        Library::open(lib.dir.clone()).unwrap()
    }

    #[test]
    fn replaces_existing_file_without_leftovers() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("Ideas ñ.notyx");
        write_atomic(&file, b"uno").unwrap();
        write_atomic(&file, b"dos").unwrap();
        assert_eq!(fs::read(&file).unwrap(), b"dos");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn notes_survive_reopening() {
        let (_dir, mut lib) = library();
        let a = lib.create("a", None).unwrap();
        let b = lib.create("b", Some("Casa ñ".into())).unwrap();
        assert_ne!(a.id, b.id);
        lib.save(&a.id, "a2", "Compras".into(), true).unwrap();
        lib.save(&b.id, "b2", "Otro título".into(), true).unwrap();
        lib.set_active(&a.id).unwrap();
        let mut lib = reopen(&lib);
        assert_eq!(lib.active(), Some(a.id.clone()));
        assert_eq!(lib.read(&a.id).unwrap(), "a2");
        assert_eq!(lib.read(&b.id).unwrap(), "b2");
        let names: Vec<_> = lib.notes().into_iter().map(|n| n.name).collect();
        assert_eq!(names, ["Compras", "Casa ñ"]);
    }

    #[test]
    fn moving_the_view_keeps_the_date() {
        let (_dir, mut lib) = library();
        let a = lib.create("a", None).unwrap();
        lib.change(&a.id, |n| n.edited = 5).unwrap();
        assert_eq!(lib.save(&a.id, "a", String::new(), false).unwrap().edited, 5);
        assert!(lib.save(&a.id, "a", String::new(), true).unwrap().edited > 5);
    }

    #[test]
    fn trash_keeps_notes_for_thirty_days() {
        let (_dir, mut lib) = library();
        let a = lib.create("a", None).unwrap();
        lib.set_deleted(&a.id, true).unwrap();
        let mut lib = reopen(&lib);
        assert!(lib.notes().is_empty());
        assert_eq!(lib.trash().len(), 1);
        assert_eq!(lib.read(&a.id).unwrap(), "a");

        lib.change(&a.id, |n| n.deleted_at = now() - KEEP + 60_000).unwrap();
        let mut lib = reopen(&lib);
        assert_eq!(lib.trash().len(), 1);
        lib.set_deleted(&a.id, false).unwrap();
        let mut lib = reopen(&lib);
        assert_eq!((lib.notes().len(), lib.trash().len()), (1, 0));

        lib.set_deleted(&a.id, true).unwrap();
        lib.change(&a.id, |n| n.deleted_at = now() - KEEP).unwrap();
        let lib = reopen(&lib);
        assert!(lib.trash().is_empty() && !lib.file(&a.id).exists());
    }

    #[test]
    fn notes_deleted_by_older_versions_get_the_full_term() {
        let (_dir, mut lib) = library();
        let a = lib.create("a", None).unwrap();
        let old = format!(r#"{{"active":null,"notes":[{{"id":"{}","name":"","edited":1,"deleted":true}}]}}"#, a.id);
        fs::write(lib.dir.join("indice.json"), old).unwrap();
        let lib = reopen(&lib);
        assert!(lib.trash()[0].deleted_at > 1 && lib.file(&a.id).exists());
    }

    #[test]
    fn only_notes_in_the_trash_can_be_purged() {
        let (_dir, mut lib) = library();
        let a = lib.create("a", None).unwrap();
        let b = lib.create("b", None).unwrap();
        assert!(lib.purge(&a.id).is_err() && lib.file(&a.id).exists());
        lib.set_deleted(&a.id, true).unwrap();
        lib.purge(&a.id).unwrap();
        assert!(lib.trash().is_empty() && !lib.file(&a.id).exists());
        assert_eq!(reopen(&lib).notes(), [b]);
    }

    #[test]
    fn broken_index_does_not_lose_notes() {
        let (_dir, mut lib) = library();
        let a = lib.create("a", None).unwrap();
        fs::write(lib.dir.join("indice.json"), b"{roto").unwrap();
        let mut lib = reopen(&lib);
        assert_eq!(lib.notes().len(), 1);
        assert_eq!(lib.read(&a.id).unwrap(), "a");
    }

    #[test]
    fn unknown_ids_are_rejected() {
        let (_dir, mut lib) = library();
        assert!(lib.read("../indice").is_err());
        assert!(lib.save("../fuera", "x", String::new(), true).is_err());
    }

    #[test]
    fn old_draft_becomes_a_note_once() {
        let (dir, mut lib) = library();
        let file = dir.path().join("borrador.json");
        let board = r#"{"format":"notyx","items":[{"id":"1"}]}"#;
        let draft = serde_json::json!({ "path": "C:/x/Plano.notyx", "dirty": true, "contents": board });
        fs::write(&file, draft.to_string()).unwrap();
        lib.import_old_draft(&file).unwrap();
        lib.import_old_draft(&file).unwrap();
        let notes = lib.notes();
        assert_eq!((notes.len(), notes[0].name.as_str()), (1, "Plano"));
        assert_eq!(lib.read(&notes[0].id).unwrap(), board);
        assert!(!file.exists() && dir.path().join("borrador-importado.json").exists());
    }

    #[test]
    fn empty_or_broken_old_draft_adds_nothing() {
        let (dir, mut lib) = library();
        let file = dir.path().join("borrador.json");
        for text in [r#"{"path":null,"contents":"{\"items\":[]}"}"#, "{roto"] {
            fs::write(&file, text).unwrap();
            lib.import_old_draft(&file).unwrap();
            assert!(lib.notes().is_empty() && !file.exists());
        }
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 3);
    }

    #[test]
    fn fijar_se_conserva_y_no_cambia_la_fecha() {
        let dir = tempfile::tempdir().unwrap();
        let mut lib = Library::open(dir.path().into()).unwrap();
        let note = lib.create("{}", None).unwrap();
        let pinned = lib.set_pinned(&note.id, true).unwrap();
        assert!(pinned.pinned && pinned.edited == note.edited);
        lib.set_deleted(&note.id, true).unwrap();
        lib.set_deleted(&note.id, false).unwrap();
        lib.save(&note.id, "{}", "Texto".into(), true).unwrap();
        assert!(Library::open(dir.path().into()).unwrap().notes()[0].pinned);
    }

    #[test]
    fn las_carpetas_guardan_notas_y_al_borrarlas_no_se_pierde_ninguna() {
        let (_dir, mut lib) = library();
        let note = lib.create("a", None).unwrap();
        let old = lib.create("b", None).unwrap();
        let (home, work) = (lib.create_folder("Casa".into()).unwrap(), lib.create_folder("Trabajo".into()).unwrap());
        assert_ne!(home.id, work.id);
        let moved = lib.set_folder(&note.id, Some(home.id.clone())).unwrap();
        assert_eq!((moved.folder.as_ref(), moved.edited), (Some(&home.id), note.edited));
        lib.set_folder(&old.id, Some(home.id.clone())).unwrap();
        lib.set_deleted(&old.id, true).unwrap();
        lib.rename_folder(&home.id, "Hogar".into()).unwrap();
        assert!(lib.set_folder(&note.id, Some("otra".into())).is_err() && lib.rename_folder("otra", "x".into()).is_err());
        let mut lib = reopen(&lib);
        assert_eq!((lib.folders()[0].name.as_str(), lib.notes()[0].folder.as_ref()), ("Hogar", Some(&home.id)));
        lib.delete_folder(&home.id).unwrap();
        let lib = reopen(&lib);
        assert_eq!((lib.folders(), lib.notes().len(), lib.trash().len()), (vec![work], 1, 1));
        assert!(lib.notes()[0].folder.is_none() && lib.trash()[0].folder.is_none());
    }

    #[test]
    fn un_indice_sin_fijadas_se_abre_igual() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("a.notyx"), "{}").unwrap();
        fs::write(dir.path().join("indice.json"), r#"{"active":"a","notes":[{"id":"a","name":"Vieja","edited":5}]}"#).unwrap();
        let notes = Library::open(dir.path().into()).unwrap().notes();
        assert!(notes[0].name == "Vieja" && !notes[0].pinned);
    }
}
