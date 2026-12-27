mod storage;
mod update;

use serde::Serialize;
use std::sync::Mutex;
use storage::{Folder, Library, Note};
use tauri::{ipc::{InvokeBody, Request}, AppHandle, Manager, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

/// Notas abiertas. Las rutas viven en Rust: la interfaz solo conoce identificadores.
#[derive(Default)]
struct Notes(Mutex<Option<Library>>);

impl Notes {
    fn with<T>(&self, f: impl FnOnce(&mut Library) -> std::io::Result<T>) -> Result<T, String> {
        let mut guard = self.0.lock().unwrap_or_else(|e| e.into_inner());
        let lib = guard.as_mut().ok_or("Las notas no están disponibles.")?;
        f(lib).map_err(|e| e.to_string())
    }
}

#[derive(Serialize)]
struct Loaded {
    notes: Vec<Note>,
    trash: Vec<Note>,
    folders: Vec<Folder>,
    active: Option<String>,
}

#[derive(Serialize)]
struct Imported {
    name: String,
    contents: String,
}

#[tauri::command(async)]
fn load_library(app: AppHandle, notes: State<Notes>) -> Result<Loaded, String> {
    let mut guard = notes.0.lock().unwrap_or_else(|e| e.into_inner());
    if guard.is_none() {
        let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
        let mut lib = Library::open(dir.join("notas")).map_err(|e| e.to_string())?;
        lib.import_old_draft(&dir.join("borrador.json")).map_err(|e| e.to_string())?;
        *guard = Some(lib);
    }
    let lib = guard.as_ref().unwrap();
    Ok(Loaded { notes: lib.notes(), trash: lib.trash(), folders: lib.folders(), active: lib.active() })
}

#[tauri::command(async)]
fn read_note(notes: State<Notes>, id: String) -> Result<String, String> {
    notes.with(|l| l.read(&id))
}

#[tauri::command(async)]
fn create_note(notes: State<Notes>, contents: String, name: Option<String>) -> Result<Note, String> {
    notes.with(|l| l.create(&contents, name))
}

#[tauri::command(async)]
fn save_note(
    notes: State<Notes>,
    id: String,
    contents: String,
    title: String,
    touched: bool,
) -> Result<Note, String> {
    notes.with(|l| l.save(&id, &contents, title, touched))
}

#[tauri::command(async)]
fn rename_note(notes: State<Notes>, id: String, name: String) -> Result<Note, String> {
    notes.with(|l| l.rename(&id, name))
}

#[tauri::command(async)]
fn set_note_pinned(notes: State<Notes>, id: String, pinned: bool) -> Result<Note, String> {
    notes.with(|l| l.set_pinned(&id, pinned))
}

#[tauri::command(async)]
fn set_note_deleted(notes: State<Notes>, id: String, deleted: bool) -> Result<Note, String> {
    notes.with(|l| l.set_deleted(&id, deleted))
}

#[tauri::command(async)]
fn purge_note(notes: State<Notes>, id: String) -> Result<(), String> {
    notes.with(|l| l.purge(&id))
}

#[tauri::command(async)]
fn create_folder(notes: State<Notes>, name: String) -> Result<Folder, String> {
    notes.with(|l| l.create_folder(name))
}

#[tauri::command(async)]
fn rename_folder(notes: State<Notes>, id: String, name: String) -> Result<Folder, String> {
    notes.with(|l| l.rename_folder(&id, name))
}

#[tauri::command(async)]
fn delete_folder(notes: State<Notes>, id: String) -> Result<(), String> {
    notes.with(|l| l.delete_folder(&id))
}

#[tauri::command(async)]
fn set_note_folder(notes: State<Notes>, id: String, folder: Option<String>) -> Result<Note, String> {
    notes.with(|l| l.set_folder(&id, folder))
}

#[tauri::command(async)]
fn set_active_note(notes: State<Notes>, id: String) -> Result<(), String> {
    notes.with(|l| l.set_active(&id))
}

/// Lee un archivo `.notyx` elegido por el usuario. La interfaz lo valida antes de crear la nota.
#[tauri::command(async)]
fn import_file(window: WebviewWindow, kind: String) -> Result<Option<Imported>, String> {
    let picked = window
        .dialog()
        .file()
        .set_parent(&window)
        .add_filter(kind, &["notyx"])
        .blocking_pick_file();
    let Some(picked) = picked else { return Ok(None) };
    let path = picked.into_path().map_err(|e| e.to_string())?;
    // Si no es texto, la interfaz lo rechaza con su propio aviso.
    let contents = String::from_utf8_lossy(&std::fs::read(&path).map_err(|e| e.to_string())?).into_owned();
    let name = path.file_stem().unwrap_or_default().to_string_lossy().into_owned();
    Ok(Some(Imported { name, contents }))
}

/// Pregunta dónde guardar y escribe el archivo. Devuelve `false` si se canceló.
fn save_as(window: &WebviewWindow, name: &str, kind: &str, ext: &str, bytes: &[u8]) -> Result<bool, String> {
    // Caracteres que Windows no admite en un nombre de archivo.
    let safe = name.replace(|c: char| c.is_control() || r#"<>:"/\|?*"#.contains(c), " ");
    let picked = window
        .dialog()
        .file()
        .set_parent(window)
        .add_filter(kind, &[ext])
        .set_file_name(format!("{}.{ext}", safe.trim()))
        .blocking_save_file();
    let Some(picked) = picked else { return Ok(false) };
    let path = picked.into_path().map_err(|e| e.to_string())?;
    storage::write_atomic(&path, bytes).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command(async)]
fn export_file(window: WebviewWindow, name: String, contents: String, kind: String) -> Result<bool, String> {
    save_as(&window, &name, &kind, "notyx", contents.as_bytes())
}

/// Recibe los bytes del PNG tal cual, sin pasar por JSON, y el nombre y el tipo en cabeceras.
#[tauri::command(async)]
fn export_image(window: WebviewWindow, request: Request<'_>) -> Result<bool, String> {
    let InvokeBody::Raw(bytes) = request.body() else { return Err("No se recibió la imagen.".into()) };
    let header = |key, other| {
        let value = request.headers().get(key).map(|v| v.as_bytes()).unwrap_or(other);
        percent_encoding::percent_decode(value).decode_utf8_lossy()
    };
    save_as(&window, &header("name", b"Notyx"), &header("kind", b"PNG"), "png", bytes)
}

pub fn run() {
    tauri::Builder::default()
        // Dos ventanas a la vez se pisarían las notas: la segunda trae la primera al frente.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(Notes::default())
        .manage(update::Pending::default())
        .invoke_handler(tauri::generate_handler![
            load_library,
            read_note,
            create_note,
            save_note,
            rename_note,
            set_note_deleted,
            set_note_pinned,
            purge_note,
            create_folder,
            rename_folder,
            delete_folder,
            set_note_folder,
            set_active_note,
            import_file,
            export_file,
            export_image,
            update::check_update,
            update::download_update,
            update::install_update
        ])
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar Notyx");
}
