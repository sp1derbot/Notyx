/**
 * Idioma de la interfaz. El texto en español es la clave: así el código se lee igual y, si a una
 * frase le falta traducción, sale en español en vez de quedar en blanco. Las pruebas avisan de las que faltan.
 */
export type Lang = "en" | "es";

const EN: Record<string, string> = {
  // Lista de notas
  "Notas": "Notes", "Nueva nota": "New note", "Volver a las notas": "Back to notes", "Ocultar la lista": "Hide the list",
  "Mostrar u ocultar la lista": "Show or hide the list", "Buscar en tus notas": "Search your notes", "Buscar en la papelera": "Search the trash",
  "Borrar la búsqueda": "Clear search", "Papelera": "Trash", "Cada nota se borra del todo a los 30 días": "Notes are deleted for good after 30 days",
  "Vaciar papelera": "Empty trash", "Importar": "Import", "Añadir un archivo .notyx a tus notas": "Add a .notyx file to your notes",
  "Exportar": "Export", "Imagen PNG": "PNG image", "Para compartir o imprimir": "To share or print", "Archivo .notyx": ".notyx file",
  "Copia que se puede importar": "A copy you can import", "Ctrl Mayús E": "Ctrl Shift E", "Ctrl Mayús S": "Ctrl Shift S",
  "Nota sin título": "Untitled note", "Hoy, {hora}": "Today, {hora}", "Ayer": "Yesterday", "Queda 1 día": "1 day left", "Quedan {n} días": "{n} days left",
  "{n} de {total}": "{n} of {total}", "Ninguna nota contiene «{texto}»": "No note contains “{texto}”", "La papelera está vacía": "The trash is empty",
  "Restaurar": "Restore", "Borrar para siempre": "Delete forever", "Fijar arriba": "Pin to top", "Dejar de fijar": "Unpin",
  "Cambiar nombre": "Rename", "Eliminar": "Delete", "Nombre de la nota": "Note name",
  // Carpetas
  "Nueva carpeta": "New folder", "Nombre de la carpeta": "Folder name", "Nota nueva en esta carpeta": "New note in this folder", "Quitar carpeta": "Remove folder",
  "Mover a una carpeta": "Move to a folder", "Sin carpeta": "No folder", "Arrastra una nota aquí": "Drag a note here",
  "Se quitó la carpeta «{carpeta}»": "Folder “{carpeta}” was removed",
  "Se quitó la carpeta «{carpeta}». Sus notas siguen en la lista.": "Folder “{carpeta}” was removed. Its notes are still in the list.",
  "La carpeta ya no existe.": "The folder no longer exists.",
  // Barra de herramientas y unión de líneas
  "Barra de herramientas": "Toolbar", "Abajo": "Bottom", "Arriba": "Top", "Izquierda": "Left", "Derecha": "Right",
  "Arrastra para llevar la barra a otro lado": "Drag to move the toolbar to another side", "Cambiar la barra de lado": "Move the toolbar to another side",
  "Unir líneas al dibujarlas": "Join lines as you draw", "Preguntar": "Ask", "Siempre": "Always", "Nunca": "Never", "Unir la línea": "Join the line",
  "Unir objetos": "Connect objects", "Unir líneas": "Join lines", "No unir": "Don't join", "Intro": "Enter",
  "Las líneas se unirán solas. Puedes cambiarlo en Configuración.": "Lines will join on their own. You can change this in Settings.",
  // Barra de arriba
  "Tablero": "Board", "Texto del objeto": "Object text", "Actualizar": "Update", "Tutorial": "Tutorial", "Deshacer": "Undo", "Rehacer": "Redo",
  "Alejar": "Zoom out", "Acercar": "Zoom in", "Volver al 100%": "Back to 100%", "Ver todo": "Fit everything", "Mayús 1": "Shift 1",
  "Sin guardar": "Not saved", "Guardando": "Saving", "Guardado": "Saved",
  // Tablero vacío
  "Tablero vacío": "Empty board", "¿Por dónde empiezas?": "Where do you want to start?", "Escribir una nota": "Write a note", "Dibujar": "Draw",
  "Añadir una imagen": "Add an image", "También puedes pegar o soltar una imagen en el tablero": "You can also paste or drop an image on the board",
  // Herramientas
  "Herramientas": "Tools", "Seleccionar": "Select", "Elegir": "Select", "Mover el tablero": "Move the board", "Mover": "Move",
  "Nota adhesiva": "Sticky note", "Lista de tareas": "Checklist", "Tareas": "Checklist", "Nota": "Note", "Texto": "Text", "Lápiz": "Pen", "Resaltador": "Highlighter", "Resaltar": "Highlight",
  "Borrador de trazos": "Stroke eraser", "Borrar": "Erase", "Rectángulo": "Rectangle", "Cuadro": "Box", "Elipse": "Ellipse",
  "Conector": "Connector", "Imagen": "Image",
  // Opciones
  "Opciones": "Options", "Amarillo": "Yellow", "Naranja": "Orange", "Rosa": "Pink", "Lima": "Lime", "Celeste": "Light blue", "Blanco": "White",
  "Tinta": "Ink", "Azul": "Blue", "Rojo": "Red", "Verde": "Green", "Violeta": "Purple", "Fino": "Thin", "Medio": "Medium", "Grueso": "Thick",
  "Letra": "Font", "Al frente": "To front", "Al fondo": "To back", "Duplicar": "Duplicate", "Agrupar": "Group", "Desagrupar": "Ungroup", "Ctrl Mayús G": "Ctrl Shift G",
  // Letra
  "Alinear a la izquierda": "Align left", "Centrar": "Center", "Alinear a la derecha": "Align right", "Letra más pequeña": "Smaller text",
  "Letra más grande": "Larger text", "Tamaño de la letra": "Text size", "Varios": "Mixed", "Ajustar la letra al sitio": "Fit text to the space", "Negrita": "Bold", "Cursiva": "Italic",
  "Subrayado": "Underline", "Tachado": "Strikethrough", "Normal": "Normal", "Moderna": "Modern", "Clásica": "Classic", "A mano": "Handwritten", "Máquina": "Typewriter",
  // Tutorial
  "Hecho": "Done", "¿Primera vez en Notyx?": "New to Notyx?",
  "Aprende lo básico en un minuto, probándolo en un tablero nuevo.": "Learn the basics in a minute by trying them on a new board.",
  "Escribe una nota": "Write a note",
  "Pulsa Nota, haz clic en el tablero y escribe lo que quieras. Al acabar, haz clic fuera.": "Press Note, click the board and type anything. When you finish, click outside it.",
  "Dibuja a mano": "Draw by hand",
  "Pulsa Lápiz y arrastra por el tablero. Encima de la barra eliges el color y el grosor.": "Press Pen and drag across the board. Choose the color and thickness above the toolbar.",
  "Muévete por el tablero": "Move around the board",
  "No tiene bordes. Gira la rueda para acercarte o alejarte, y arrastra con Espacio pulsado para desplazarte.": "It has no edges. Turn the wheel to zoom in or out, and hold Space while you drag to move.",
  "Haz una lista de tareas": "Make a task list",
  "Pulsa Elegir, haz clic en tu nota y después en Tareas, en la barra de colores. Luego marca la casilla con un clic.": "Press Select, click your note and then Checklist, next to the colors. Click the checkbox to tick it.",
  "Pulsa Tareas, haz clic en el tablero y escribe la primera. Haz clic fuera y marca la casilla.": "Press Checklist, click the board and type the first task. Click outside it and tick the checkbox.",
  "Ya sabes lo básico": "You know the basics",
  "Todo se guarda solo. En Notas tienes tus tableros, y lo que elimines espera 30 días en la papelera.": "Everything saves on its own. Your boards are in Notes, and anything you delete stays in the trash for 30 days.",
  "Paso {n} de {total}": "Step {n} of {total}", "Empezar": "Start", "Terminar": "Finish", "Saltar paso": "Skip step", "Ahora no": "Not now", "Salir": "Exit",
  // Configuración
  "Configuración": "Settings", "Cerrar": "Close", "Color": "Color", "Turquesa": "Turquoise", "Otro color": "Custom color", "Idioma": "Language",
  "Actualizaciones": "Updates", "Versión {version}": "Version {version}", "Buscar actualizaciones": "Check for updates", "Buscando": "Checking",
  "Al día: versión {version}": "Up to date: version {version}", "Hay una versión nueva: {version}": "A new version is available: {version}",
  "Desarrollado por Sp1derbot": "Developed by Sp1derbot", "No se pudo comprobar. Revisa tu conexión.": "Could not check. Look at your connection.",
  // Avisos
  "No se pudieron guardar los últimos cambios": "The latest changes could not be saved", "Reintentar": "Try again", "Cerrar sin guardar": "Close without saving",
  "Cancelar": "Cancel", "No se podrá recuperar": "This cannot be undone", "Conservar": "Keep",
  "Añadiendo la imagen": "Adding the image", "Añadiendo {n} imágenes": "Adding {n} images",
  "No se pudo leer una imagen. Prueba con PNG, JPG, WebP o GIF.": "One image could not be read. Try PNG, JPG, WebP or GIF.",
  "No se pudieron leer {n} imágenes. Prueba con PNG, JPG, WebP o GIF.": "{n} images could not be read. Try PNG, JPG, WebP or GIF.",
  "Solo se pueden soltar imágenes en el tablero.": "Only images can be dropped on the board.",
  "No se pudo guardar la nota: {error}": "The note could not be saved: {error}", "No se pudo abrir «{nota}»: {error}": "“{nota}” could not be opened: {error}",
  "«{nota}» está en la papelera": "“{nota}” is in the trash", "Se restauró «{nota}»": "“{nota}” was restored", "Abrir": "Open",
  "¿Borrar «{nota}» para siempre?": "Delete “{nota}” forever?", "¿Borrar las {n} notas de la papelera para siempre?": "Delete all {n} notes in the trash forever?",
  "Copia exportada": "Copy exported", "Imagen guardada": "Image saved", "Instalar Notyx {version}": "Install Notyx {version}", "Descargando": "Downloading",
  "No se actualizó porque hay cambios sin guardar.": "Notyx did not update because some changes are not saved.",
  "No se pudo actualizar. Tu versión sigue funcionando; prueba más tarde.": "Notyx could not update. Your version still works; try again later.",
  "No se pudieron abrir tus notas: {error}": "Your notes could not be opened: {error}",
  // Errores que llegan del formato de archivo y de Rust
  "El archivo está dañado o no es un tablero de Notyx.": "The file is damaged or is not a Notyx board.", "El archivo no es un tablero de Notyx.": "The file is not a Notyx board.",
  "El tablero se creó con una versión más nueva de Notyx.": "The board was made with a newer version of Notyx.", "El tablero está incompleto.": "The board is incomplete.",
  "El tablero contiene una imagen dañada.": "The board contains a damaged image.", "El tablero contiene un objeto dañado.": "The board contains a damaged object.",
  "El tablero contiene un conector dañado.": "The board contains a damaged connector.",
  "El tablero está vacío: añade algo antes de exportarlo.": "The board is empty. Add something before you export it.", "No se pudo crear la imagen.": "The image could not be created.",
  "Las notas no están disponibles.": "Notes are not available.", "No se recibió la imagen.": "The image was not received.", "La nota ya no existe.": "The note no longer exists.",
  "La nota no está en la papelera.": "The note is not in the trash.", "No hay ninguna actualización.": "There is no update.",
  "Nota de Notyx": "Notyx note",
};

let now: Lang = "en";
export const lang = (): Lang => now;
export const setLang = (l: Lang): void => { now = l; };
export const translated = (text: string): boolean => text in EN;

/** Texto en el idioma elegido, con los datos en su sitio. */
export function t(text: string, data: Record<string, string | number> = {}): string {
  return (now === "en" ? EN[text] ?? text : text).replace(/\{(\w+)\}/g, (all, k) => (k in data ? String(data[k]) : all));
}

const ATTRIBUTES = ["data-tip", "data-key", "aria-label", "placeholder"];
let fixed: (() => void)[] | null = null;
/** Traduce lo que viene escrito en index.html. La primera vez recuerda el original de cada texto. */
export function translatePage(): void {
  if (!fixed) {
    fixed = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode as globalThis.Text, all = node.data, text = all.trim();
      if (translated(text)) fixed.push(() => { node.data = all.replace(text, () => t(text)); });
    }
    for (const a of ATTRIBUTES) for (const el of document.querySelectorAll(`[${a}]`)) {
      const text = el.getAttribute(a)!;
      if (translated(text)) fixed.push(() => el.setAttribute(a, t(text)));
    }
  }
  document.documentElement.lang = now;
  for (const f of fixed) f();
}
