// Sonido corto para avisar que llegó una notificación. Se genera con la Web Audio API
// (dos notas suaves), así no hace falta ningún archivo de audio.
import { leerPreferencias } from './preferencias.js';

let contexto = null;

function obtenerContexto() {
  if (contexto) return contexto;
  const Contexto = window.AudioContext ?? window.webkitAudioContext;
  if (!Contexto) return null;
  contexto = new Contexto();
  return contexto;
}

/**
 * Los navegadores no dejan sonar audio hasta que la persona toca la página. Se deja listo el
 * audio con el primer clic, toque o tecla (también tras recargar), así que cuando llegue la
 * notificación el sonido ya está permitido. Devuelve una función para quitar los oyentes.
 */
export function prepararSonido() {
  const eventos = ['pointerdown', 'keydown', 'touchstart'];
  const desbloquear = () => {
    try {
      const ctx = obtenerContexto();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch {
      /* sin audio disponible */
    }
    quitar();
  };
  const quitar = () =>
    eventos.forEach((e) => window.removeEventListener(e, desbloquear));
  eventos.forEach((e) =>
    window.addEventListener(e, desbloquear, { passive: true })
  );
  return quitar;
}

/** Toca una nota con un volumen que sube y baja rápido (para que no suene a "clic"). */
function nota(ctx, frecuencia, inicio, duracion) {
  const oscilador = ctx.createOscillator();
  const volumen = ctx.createGain();
  oscilador.type = 'sine';
  oscilador.frequency.value = frecuencia;
  volumen.gain.setValueAtTime(0.0001, inicio);
  volumen.gain.exponentialRampToValueAtTime(0.18, inicio + 0.02);
  volumen.gain.exponentialRampToValueAtTime(0.0001, inicio + duracion);
  oscilador.connect(volumen).connect(ctx.destination);
  oscilador.start(inicio);
  oscilador.stop(inicio + duracion + 0.05);
}

/**
 * Reproduce el aviso si la persona no lo silenció. Si el navegador todavía no permite audio
 * (no hubo ningún clic en la página) simplemente no suena, sin mostrar errores.
 */
export async function sonarNotificacion({ forzar = false } = {}) {
  if (!forzar && !leerPreferencias().sonido) return;
  try {
    const ctx = obtenerContexto();
    if (!ctx) return;
    if (ctx.state === 'suspended') await ctx.resume();
    if (ctx.state !== 'running') return;
    const ahora = ctx.currentTime;
    nota(ctx, 880, ahora, 0.22);
    nota(ctx, 1318.5, ahora + 0.16, 0.34);
  } catch {
    /* el sonido es un extra: nunca debe romper la pantalla */
  }
}
