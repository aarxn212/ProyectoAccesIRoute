// Hook para dictar texto con el microfono usando la Web Speech API del navegador.
// Funciona en Chrome, Edge y Safari. En Firefox no existe, asi que "soportado" sera false.
import { useEffect, useRef, useState } from 'react';

const Reconocimiento =
  typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

const MENSAJES_ERROR = {
  'not-allowed': 'Permiso de micrófono denegado. Actívalo en el navegador.',
  'service-not-allowed': 'El navegador no permite el reconocimiento de voz.',
  'no-speech': 'No se ha detectado voz. Inténtalo de nuevo.',
  'audio-capture': 'No se ha encontrado ningún micrófono.',
  network: 'Error de red en el reconocimiento de voz.'
};

export default function useReconocimientoVoz({ idioma = 'es-ES', onTexto }) {
  const [escuchando, setEscuchando] = useState(false);
  const [errorVoz, setErrorVoz] = useState(null);
  const reconocimientoRef = useRef(null);
  const onTextoRef = useRef(onTexto);

  // Guardar siempre la ultima version del callback sin reiniciar el reconocimiento
  useEffect(() => {
    onTextoRef.current = onTexto;
  });

  // Cortar el microfono si el componente se desmonta
  useEffect(() => () => reconocimientoRef.current?.abort(), []);

  function empezar() {
    if (!Reconocimiento || reconocimientoRef.current) return;
    setErrorVoz(null);

    const rec = new Reconocimiento();
    rec.lang = idioma;
    rec.interimResults = true; // ir mostrando el texto mientras se habla
    rec.continuous = false; // se para solo al dejar de hablar

    rec.onresult = (evento) => {
      const texto = Array.from(evento.results)
        .map((resultado) => resultado[0].transcript)
        .join('');
      onTextoRef.current?.(texto);
    };

    rec.onerror = (evento) => {
      if (evento.error === 'aborted') return;
      setErrorVoz(MENSAJES_ERROR[evento.error] || 'No se pudo usar el reconocimiento de voz.');
    };

    rec.onend = () => {
      reconocimientoRef.current = null;
      setEscuchando(false);
    };

    reconocimientoRef.current = rec;
    setEscuchando(true);
    rec.start();
  }

  function parar() {
    reconocimientoRef.current?.stop();
  }

  return { soportado: Boolean(Reconocimiento), escuchando, errorVoz, empezar, parar };
}
