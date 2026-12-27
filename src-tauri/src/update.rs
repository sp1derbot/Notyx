//! Actualizaciones: la interfaz solo recibe el número de versión. La dirección, la clave pública
//! y la comprobación de la firma se quedan en Rust.

use std::{sync::Mutex, time::Duration};
use tauri::{AppHandle, State};
use tauri_plugin_updater::{Update, UpdaterExt};

/// Versión encontrada y, una vez descargada, su instalador ya comprobado.
#[derive(Default)]
pub struct Pending(Mutex<Option<(Update, Vec<u8>)>>);

impl Pending {
    fn set(&self, value: Option<(Update, Vec<u8>)>) {
        *self.0.lock().unwrap_or_else(|e| e.into_inner()) = value;
    }
    fn get(&self) -> Result<(Update, Vec<u8>), String> {
        self.0.lock().unwrap_or_else(|e| e.into_inner()).clone().ok_or_else(|| "No hay ninguna actualización.".into())
    }
}

/// Número de la versión nueva, si la hay.
#[tauri::command]
pub async fn check_update(app: AppHandle, pending: State<'_, Pending>) -> Result<Option<String>, String> {
    let updater = app.updater_builder().timeout(Duration::from_secs(15)).build().map_err(|e| e.to_string())?;
    let mut found = updater.check().await.map_err(|e| e.to_string())?;
    // El límite corto es para preguntar; con una conexión lenta la descarga necesita más.
    if let Some(u) = &mut found {
        u.timeout = Some(Duration::from_secs(600));
    }
    let version = found.as_ref().map(|u| u.version.clone());
    pending.set(found.map(|u| (u, Vec::new())));
    Ok(version)
}

#[tauri::command]
pub async fn download_update(pending: State<'_, Pending>) -> Result<(), String> {
    let (update, _) = pending.get()?;
    let bytes = update.download(|_, _| {}, || {}).await.map_err(|e| e.to_string())?;
    pending.set(Some((update, bytes)));
    Ok(())
}

/// Abre el instalador y cierra Notyx; el instalador vuelve a abrirlo. Las notas deben estar ya guardadas.
#[tauri::command(async)]
pub fn install_update(pending: State<Pending>) -> Result<(), String> {
    let (update, bytes) = pending.get()?;
    update.install(bytes).map_err(|e| e.to_string())
}
