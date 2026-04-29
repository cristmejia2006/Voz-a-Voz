const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const config = window.VOZ_A_VOZ_CONFIG || {};
const supabaseConfig = config.supabaseUrl && config.supabaseAnonKey
  ? window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey)
  : null;
const HISTORY_STORAGE_KEY = "voz-a-voz-history";
const PLAYBACK_STORAGE_KEY = "voz-a-voz-current-playback";

const state = {
  history: [],
  availableVoices: [],
  currentPlayback: null,
};

const LANGUAGE_OPTIONS = [
  { locale: "en-US", label: "Ingles", translationCode: "en", voiceLocales: ["en-US", "en-GB", "en"] },
  { locale: "zh-CN", label: "Mandarin", translationCode: "zh-CN", voiceLocales: ["zh-CN", "zh-TW", "zh"] },
  { locale: "hi-IN", label: "Hindi", translationCode: "hi", voiceLocales: ["hi-IN", "hi"] },
  { locale: "es-ES", label: "Espanol", translationCode: "es", voiceLocales: ["es-ES", "es-MX", "es-US", "es"] },
  { locale: "ar-SA", label: "Arabe", translationCode: "ar", voiceLocales: ["ar-SA", "ar-EG", "ar-AE", "ar"] },
  { locale: "fr-FR", label: "Frances", translationCode: "fr", voiceLocales: ["fr-FR", "fr-CA", "fr"] },
  { locale: "bn-BD", label: "Bengali", translationCode: "bn", voiceLocales: ["bn-BD", "bn-IN", "bn"] },
  { locale: "pt-BR", label: "Portugues", translationCode: "pt", voiceLocales: ["pt-BR", "pt-PT", "pt"] },
  { locale: "ru-RU", label: "Ruso", translationCode: "ru", voiceLocales: ["ru-RU", "ru"] },
  { locale: "ur-PK", label: "Urdu", translationCode: "ur", voiceLocales: ["ur-PK", "ur-IN", "ur"] },
];

const elements = {
  sourceLanguage: document.getElementById("sourceLanguage"),
  targetLanguage: document.getElementById("targetLanguage"),
  startButton: document.getElementById("startButton"),
  swapButton: document.getElementById("swapButton"),
  replayButton: document.getElementById("replayButton"),
  clearButton: document.getElementById("clearButton"),
  statusBadge: document.getElementById("statusBadge"),
  savingBadge: document.getElementById("savingBadge"),
  originalText: document.getElementById("originalText"),
  translatedText: document.getElementById("translatedText"),
  historyList: document.getElementById("historyList"),
};

function inicializarConexionSupabase() {
  if (supabaseConfig) {
    setSavingStatus("Supabase conectado", "saved");
    return;
  }

  setSavingStatus("Supabase no configurado", "muted");
}

function setStatus(label, variant) {
  elements.statusBadge.textContent = label;
  elements.statusBadge.className = `badge ${variant}`;
}

function setSavingStatus(label, variant = "muted") {
  elements.savingBadge.textContent = label;
  elements.savingBadge.className = `badge ${variant}`;
}

function persistHistory() {
  localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(state.history));
}

function persistCurrentPlayback() {
  if (!state.currentPlayback) {
    localStorage.removeItem(PLAYBACK_STORAGE_KEY);
    return;
  }

  localStorage.setItem(PLAYBACK_STORAGE_KEY, JSON.stringify(state.currentPlayback));
}

function syncReplayButton() {
  elements.replayButton.disabled = !state.currentPlayback;
}

function hydrateLocalState() {
  try {
    const storedHistory = localStorage.getItem(HISTORY_STORAGE_KEY);
    const storedPlayback = localStorage.getItem(PLAYBACK_STORAGE_KEY);

    state.history = storedHistory ? JSON.parse(storedHistory) : [];
    state.currentPlayback = storedPlayback ? JSON.parse(storedPlayback) : null;

    if (state.currentPlayback?.text) {
      elements.translatedText.textContent = state.currentPlayback.text;
    }
  } catch (error) {
    state.history = [];
    state.currentPlayback = null;
    localStorage.removeItem(HISTORY_STORAGE_KEY);
    localStorage.removeItem(PLAYBACK_STORAGE_KEY);
  }

  syncReplayButton();
}

function renderHistory() {
  if (!state.history.length) {
    elements.historyList.innerHTML = "<li class=\"history-item\"><p class=\"meta\">Todavia no hay mensajes.</p></li>";
    return;
  }

  elements.historyList.innerHTML = state.history
    .map(
      (entry) => `
        <li class="history-item">
          <p class="meta">${entry.fromLabel} -> ${entry.toLabel} · ${entry.time}</p>
          <div class="pair">
            <p><strong>Original:</strong> ${entry.original}</p>
            <p><strong>Traducido:</strong> ${entry.translated}</p>
          </div>
        </li>
      `
    )
    .join("");
}

function normalizeLanguageCode(languageCode) {
  return languageCode.split("-")[0];
}

function getLanguageConfig(locale) {
  return LANGUAGE_OPTIONS.find((language) => language.locale === locale) || null;
}

function getLanguageLabel(locale) {
  return getLanguageConfig(locale)?.label || locale;
}

function getTranslationLanguageCode(locale) {
  return getLanguageConfig(locale)?.translationCode || normalizeLanguageCode(locale);
}

function loadAvailableVoices() {
  if (!("speechSynthesis" in window)) {
    state.availableVoices = [];
    return;
  }

  state.availableVoices = window.speechSynthesis.getVoices();
}

function findVoiceForLanguage(locale) {
  const language = getLanguageConfig(locale);
  const voiceLocales = language?.voiceLocales || [locale, normalizeLanguageCode(locale)];

  for (const voiceLocale of voiceLocales) {
    const normalizedVoiceLocale = voiceLocale.toLowerCase();
    const matchingVoice =
      state.availableVoices.find((voice) => voice.lang?.toLowerCase() === normalizedVoiceLocale) ||
      state.availableVoices.find((voice) => voice.lang?.toLowerCase().startsWith(`${normalizedVoiceLocale}-`));

    if (matchingVoice) {
      return matchingVoice;
    }
  }

  return null;
}

function populateLanguageSelects() {
  const optionsMarkup = LANGUAGE_OPTIONS.map(
    (language) => `<option value="${language.locale}">${language.label}</option>`
  ).join("");

  elements.sourceLanguage.innerHTML = optionsMarkup;
  elements.targetLanguage.innerHTML = optionsMarkup;
  elements.sourceLanguage.value = "es-ES";
  elements.targetLanguage.value = "en-US";
}

function initializeTranslationStatus() {
  if (
    (config.translation?.provider === "google-free" ||
      config.translation?.provider === "mymemory") &&
    !config.translation?.endpoint
  ) {
    setStatus("Listo · traduccion real", "idle");
    return;
  }

  setStatus("Listo", "idle");
}

async function traducirConMyMemory(text, sourceLanguage, targetLanguage) {
  const source = getTranslationLanguageCode(sourceLanguage);
  const target = getTranslationLanguageCode(targetLanguage);
  const params = new URLSearchParams({
    q: text,
    langpair: `${source}|${target}`,
  });

  const response = await fetch(
    `https://api.mymemory.translated.net/get?${params.toString()}`
  );

  if (!response.ok) {
    throw new Error(`MyMemory respondio con ${response.status}.`);
  }

  const data = await response.json();
  const translatedText = data?.responseData?.translatedText;

  if (!translatedText) {
    throw new Error("MyMemory no devolvio una traduccion valida.");
  }

  return translatedText;
}

async function traducirConGoogleFree(text, sourceLanguage, targetLanguage) {
  const source = getTranslationLanguageCode(sourceLanguage);
  const target = getTranslationLanguageCode(targetLanguage);
  const params = new URLSearchParams({
    client: "gtx",
    sl: source,
    tl: target,
    dt: "t",
    q: text,
  });

  const response = await fetch(
    `https://translate.googleapis.com/translate_a/single?${params.toString()}`
  );

  if (!response.ok) {
    throw new Error(`Google Translate respondio con ${response.status}.`);
  }

  const data = await response.json();
  const translatedText = Array.isArray(data?.[0])
    ? data[0].map((part) => part?.[0] || "").join("").trim()
    : "";

  if (!translatedText) {
    throw new Error("Google Translate no devolvio una traduccion valida.");
  }

  return translatedText;
}

function capturarVoz(language) {
  return new Promise((resolve, reject) => {
    if (!SpeechRecognition) {
      reject(new Error("Tu navegador no soporta reconocimiento de voz."));
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = language;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;

    let settled = false;

    recognition.onstart = () => {
      setStatus("Escuchando...", "listening");
    };

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript.trim();
      settled = true;
      resolve(transcript);
    };

    recognition.onerror = (event) => {
      reject(new Error(`Error de voz: ${event.error}`));
    };

    recognition.onend = () => {
      if (!settled) {
        reject(new Error("No se detecto voz util antes del silencio."));
      }
    };

    recognition.start();
  });
}

async function traducirTexto(text, sourceLanguage, targetLanguage) {
  const endpoint = config.translation?.endpoint;
  const provider = config.translation?.provider || "custom";

  setStatus("Traduciendo...", "translating");

  if (provider === "google-free" && !endpoint) {
    try {
      return await traducirConGoogleFree(text, sourceLanguage, targetLanguage);
    } catch (error) {
      return traducirConMyMemory(text, sourceLanguage, targetLanguage);
    }
  }

  if (provider === "mymemory" && !endpoint) {
    return traducirConMyMemory(text, sourceLanguage, targetLanguage);
  }

  if (!endpoint) {
    throw new Error("Falta configurar el endpoint de traduccion en config.js.");
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(config.translation?.apiKey
        ? { Authorization: `Bearer ${config.translation.apiKey}` }
        : {}),
    },
    body: JSON.stringify({
      text,
      source: getTranslationLanguageCode(sourceLanguage),
      target: getTranslationLanguageCode(targetLanguage),
    }),
  });

  if (!response.ok) {
    throw new Error(`La API de traduccion respondio con ${response.status}.`);
  }

  const data = await response.json();
  const translatedText = data.translatedText || data.translation || data.text;

  if (!translatedText) {
    throw new Error("La API no devolvio ningun texto traducido.");
  }

  return translatedText;
}

function hablarTraduccion(text, language) {
  return new Promise((resolve, reject) => {
    if (!("speechSynthesis" in window)) {
      reject(new Error("Tu navegador no soporta sintesis de voz."));
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language;
    utterance.rate = 1;
    utterance.pitch = 1;

    const matchingVoice = findVoiceForLanguage(language);
    const playbackLanguage = matchingVoice?.lang || language;
    utterance.lang = playbackLanguage;

    if (matchingVoice) {
      utterance.voice = matchingVoice;
    }

    utterance.onstart = () => {
      setStatus("Reproduciendo...", "speaking");
    };

    utterance.onend = () => {
      resolve();
    };

    utterance.onerror = (event) => {
      reject(new Error(`No se pudo reproducir la traduccion: ${event.error || "desconocido"}.`));
    };

    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  });
}

async function guardarEnSupabase(originalText, translatedText, emitter) {
  if (!supabaseConfig) {
    setSavingStatus("Supabase no configurado", "muted");
    return;
  }

  setSavingStatus("Guardando...", "muted");

  const { error } = await supabaseConfig
    .from("conversaciones")
    .insert({
      texto_original: originalText,
      texto_traducido: translatedText,
      emisor: emitter,
    });

  if (error) {
    if (error.message?.includes("row-level security policy")) {
      throw new Error("Supabase bloqueo el guardado por RLS. Falta una politica INSERT.");
    }

    throw new Error(error.message || "No se pudo guardar en Supabase.");
  }

  setSavingStatus("Guardado", "saved");
}

async function procesoTraduccionFluida() {
  const sourceLanguage = elements.sourceLanguage.value;
  const targetLanguage = elements.targetLanguage.value;

  if (sourceLanguage === targetLanguage) {
    throw new Error("El idioma origen y destino no pueden ser iguales.");
  }

  const originalText = await capturarVoz(sourceLanguage);
  elements.originalText.textContent = originalText || "No se detecto texto.";

  const translatedText = await traducirTexto(
    originalText,
    sourceLanguage,
    targetLanguage
  );

  elements.translatedText.textContent = translatedText;
  state.currentPlayback = {
    text: translatedText,
    language: targetLanguage,
  };
  persistCurrentPlayback();
  syncReplayButton();

  const historyEntry = {
    original: originalText,
    translated: translatedText,
    fromLabel: getLanguageLabel(sourceLanguage),
    toLabel: getLanguageLabel(targetLanguage),
    time: new Date().toLocaleTimeString(),
  };

  state.history.unshift(historyEntry);
  state.history = state.history.slice(0, 8);
  persistHistory();
  renderHistory();

  const speakingTask = hablarTraduccion(translatedText, targetLanguage);
  const savingTask = guardarEnSupabase(originalText, translatedText, "local")
    .catch((error) => {
      setSavingStatus(error.message || "Error al guardar", "error");
      console.error(error);
    });

  await Promise.allSettled([speakingTask, savingTask]);
  initializeTranslationStatus();
}

async function reproducirUltimaTraduccion() {
  if (!state.currentPlayback) {
    return;
  }

  try {
    await hablarTraduccion(state.currentPlayback.text, state.currentPlayback.language);
    initializeTranslationStatus();
  } catch (error) {
    setStatus(error.message, "error");
    console.error(error);
  }
}

async function iniciarFlujo() {
  elements.startButton.disabled = true;
  setSavingStatus("Sin guardar", "muted");

  try {
    await procesoTraduccionFluida();
  } catch (error) {
    setStatus(error.message, "error");
    console.error(error);
  } finally {
    elements.startButton.disabled = false;
  }
}

function invertirIdiomas() {
  const sourceValue = elements.sourceLanguage.value;
  elements.sourceLanguage.value = elements.targetLanguage.value;
  elements.targetLanguage.value = sourceValue;
}

elements.startButton.addEventListener("click", iniciarFlujo);
elements.swapButton.addEventListener("click", invertirIdiomas);
elements.replayButton.addEventListener("click", reproducirUltimaTraduccion);
elements.clearButton.addEventListener("click", () => {
  state.history = [];
  state.currentPlayback = null;
  elements.originalText.textContent = "Esperando voz...";
  elements.translatedText.textContent = "La traduccion aparecera aqui.";
  persistHistory();
  persistCurrentPlayback();
  syncReplayButton();
  renderHistory();
});

populateLanguageSelects();
hydrateLocalState();
loadAvailableVoices();
if ("speechSynthesis" in window) {
  window.speechSynthesis.addEventListener("voiceschanged", loadAvailableVoices);
}
renderHistory();
inicializarConexionSupabase();
initializeTranslationStatus();
