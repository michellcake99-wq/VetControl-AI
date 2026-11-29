const TIPOS = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_ORIGINAL = 10 * 1024 * 1024; // 10 MB antes de reducirla

/**
 * Reduce una foto en el navegador antes de enviarla: la recorta en cuadrado,
 * la deja de `lado` x `lado` píxeles y la convierte a JPEG.
 * Así pesa poco (≈ 20-60 KB) y se puede guardar en la base de datos.
 * @returns {Promise<string>} data URL "data:image/jpeg;base64,…"
 */
export async function reducirImagen(archivo, lado = 400, calidad = 0.82) {
  if (!TIPOS.includes(archivo.type)) {
    throw new Error('La foto debe ser una imagen JPG, PNG o WebP.');
  }
  if (archivo.size > MAX_ORIGINAL) {
    throw new Error('La foto pesa más de 10 MB. Elige una más liviana.');
  }
  const url = URL.createObjectURL(archivo);
  try {
    const img = await new Promise((resolver, rechazar) => {
      const imagen = new Image();
      imagen.onload = () => resolver(imagen);
      imagen.onerror = () => rechazar(new Error('No se pudo leer la imagen.'));
      imagen.src = url;
    });
    // Recorte cuadrado centrado (como una foto de perfil)
    const corte = Math.min(img.width, img.height);
    const lienzo = document.createElement('canvas');
    lienzo.width = lado;
    lienzo.height = lado;
    const ctx = lienzo.getContext('2d');
    ctx.fillStyle = '#ffffff'; // fondo blanco para PNG con transparencia
    ctx.fillRect(0, 0, lado, lado);
    ctx.drawImage(
      img,
      (img.width - corte) / 2,
      (img.height - corte) / 2,
      corte,
      corte,
      0,
      0,
      lado,
      lado
    );
    return lienzo.toDataURL('image/jpeg', calidad);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// El servidor acepta hasta 400 KB de texto por imagen de fondo
const MAX_FONDO = 380000;

/**
 * Prepara una imagen para usarla de fondo del chat: la reduce a máximo `ancho` píxeles de ancho
 * (sin recortarla) y la convierte a JPEG; si todavía pesa mucho, baja la calidad hasta que quepa.
 * @returns {Promise<string>} data URL "data:image/jpeg;base64,…"
 */
export async function reducirFondo(archivo, ancho = 1280) {
  if (!TIPOS.includes(archivo.type)) {
    throw new Error('La imagen debe ser JPG, PNG o WebP.');
  }
  if (archivo.size > MAX_ORIGINAL) {
    throw new Error('La imagen pesa más de 10 MB. Elige una más liviana.');
  }
  const url = URL.createObjectURL(archivo);
  try {
    const img = await new Promise((resolver, rechazar) => {
      const imagen = new Image();
      imagen.onload = () => resolver(imagen);
      imagen.onerror = () => rechazar(new Error('No se pudo leer la imagen.'));
      imagen.src = url;
    });
    let escala = Math.min(1, ancho / Math.max(img.width, img.height));
    for (let intento = 0; intento < 6; intento++) {
      const lienzo = document.createElement('canvas');
      lienzo.width = Math.max(1, Math.round(img.width * escala));
      lienzo.height = Math.max(1, Math.round(img.height * escala));
      const ctx = lienzo.getContext('2d');
      ctx.fillStyle = '#ffffff'; // fondo blanco para PNG con transparencia
      ctx.fillRect(0, 0, lienzo.width, lienzo.height);
      ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height);
      const resultado = lienzo.toDataURL('image/jpeg', 0.72);
      if (resultado.length <= MAX_FONDO) return resultado;
      escala *= 0.75; // más pequeña hasta que quepa
    }
    throw new Error(
      'No se pudo reducir lo suficiente. Prueba con otra imagen.'
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
