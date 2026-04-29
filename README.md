# Voz a Voz

`Voz a Voz` es una app web de traduccion por voz en tiempo real. Su objetivo es escuchar una frase, convertirla en texto, traducirla, reproducirla en otro idioma y guardar el intercambio.

La app esta pensada como un prototipo funcional de traductor conversacional con enfoque en fluidez: el usuario habla, la app procesa la frase y responde con texto y audio.

## Estructura Del Proyecto

```text
voz a voz/
|-- index.html
|-- styles.css
|-- app.js
|-- config.js
|-- server.js
|-- package.json
|-- package-lock.json
`-- node_modules/
```

## Funcion De Cada Archivo

- `index.html`
  Contiene la estructura visual de la app: selectores de idioma, botones, panel de texto original, panel de texto traducido e historial.

- `styles.css`
  Define la apariencia de la interfaz, el layout responsive, colores, badges de estado y tarjetas del historial.

- `app.js`
  Es el archivo principal. Maneja reconocimiento de voz, traduccion, reproduccion de audio, historial local, boton de replay, integracion con Supabase y persistencia local.

- `config.js`
  Guarda la configuracion del proyecto: URL de Supabase, publishable key y proveedor de traduccion.

- `server.js`
  Levanta un servidor HTTP simple para servir la app localmente en `localhost`.

- `package.json`
  Define el proyecto Node.js y la dependencia usada para Supabase.

## Tecnologias Utilizadas

- `HTML`
  Para la estructura de la interfaz.

- `CSS`
  Para estilos y responsive layout.

- `JavaScript`
  Para toda la logica de la aplicacion.

- `@supabase/supabase-js`
  Libreria instalada con npm para conectarse a Supabase y guardar conversaciones.

- `Web Speech API`
  API nativa del navegador para reconocimiento de voz y sintesis de voz.

- `Google Translate endpoint`
  Se usa como traductor principal sin libreria instalada, consumido con `fetch`.

- `MyMemory Translation API`
  Se usa como respaldo si la traduccion principal falla.

- `localStorage`
  Se usa para guardar historial local y la ultima traduccion reproducible sin necesidad de volver a consultar internet.

## Flujo General De La Aplicacion

La app sigue este flujo:

1. El usuario selecciona idioma origen e idioma destino.
2. Presiona `Iniciar escucha`.
3. La app activa el microfono con `SpeechRecognition`.
4. Cuando detecta que la frase termino, convierte voz a texto.
5. El texto se envia al traductor.
6. La respuesta traducida aparece en pantalla.
7. La app intenta reproducir el texto traducido con `speechSynthesis`.
8. En paralelo intenta guardar el intercambio en Supabase.
9. La traduccion queda guardada tambien en memoria local para replay offline parcial.

## Logica Principal En app.js

Estas son las piezas mas importantes:

- `capturarVoz(language)`
  Escucha el microfono y devuelve el texto reconocido.

- `traducirTexto(text, sourceLanguage, targetLanguage)`
  Decide que proveedor usar para traducir.

- `traducirConGoogleFree(...)`
  Proveedor principal de traduccion.

- `traducirConMyMemory(...)`
  Proveedor de respaldo si falla el principal.

- `hablarTraduccion(text, language)`
  Reproduce la traduccion con la voz del navegador.

- `guardarEnSupabase(originalText, translatedText, emitter)`
  Inserta el intercambio en la tabla `conversaciones`.

- `reproducirUltimaTraduccion()`
  Reproduce otra vez la ultima traduccion sin volver a traducir.

- `persistHistory()` y `persistCurrentPlayback()`
  Guardan datos en `localStorage`.

- `hydrateLocalState()`
  Recupera historial y ultima traduccion al recargar la pagina.

## Idiomas Soportados En La Interfaz

Actualmente la interfaz trabaja con 10 idiomas:

- Ingles
- Mandarin
- Hindi
- Espanol
- Arabe
- Frances
- Bengali
- Portugues
- Ruso
- Urdu

Cada idioma tiene:

- `locale`
  Para voz y sintesis.

- `translationCode`
  Para el proveedor de traduccion.

- `voiceLocales`
  Lista de variantes para intentar encontrar una voz compatible en el navegador.

## Funcionalidades Implementadas

- Traduccion de voz a texto.
- Traduccion automatica entre varios idiomas.
- Reproduccion de audio del texto traducido.
- Boton `Reproducir otra vez`.
- Historial local visible en la interfaz.
- Persistencia del historial en `localStorage`.
- Persistencia de la ultima traduccion reproducible.
- Guardado remoto en Supabase.
- Mensajes de estado para:
  - escuchando
  - traduciendo
  - reproduciendo
  - guardando
  - errores

## Como Ejecutar El Proyecto

1. Instala dependencias:

```bash
npm install
```

2. Inicia el servidor:

```bash
npm start
```

3. Abre la URL que aparezca en consola:

```text
http://localhost:3000
```

Si el puerto `3000` esta ocupado, el servidor intenta otro puerto.

## Configuracion De Supabase

La configuracion actual vive en `config.js`:

```js
window.VOZ_A_VOZ_CONFIG = {
  supabaseUrl: "https://TU-PROYECTO.supabase.co",
  supabaseAnonKey: "TU-PUBLISHABLE-KEY",
  translation: {
    provider: "google-free",
    endpoint: "",
    apiKey: "",
  },
};
```

## Tabla Esperada En Supabase

La app intenta guardar en una tabla llamada `conversaciones`:

```sql
create table conversaciones (
  id bigint generated always as identity primary key,
  texto_original text not null,
  texto_traducido text not null,
  emisor text not null,
  created_at timestamptz default now()
);
```

## Politica Necesaria En Supabase

Si tienes activado `RLS`, necesitas una politica `INSERT`, si no el guardado fallara.

Ejemplo:

```sql
create policy "allow insert conversaciones"
on public.conversaciones
for insert
to anon
with check (true);
```

## Como Funciona La Traduccion

La app usa esta prioridad:

1. `google-free`
   Proveedor principal actual.

2. `mymemory`
   Respaldo si falla el principal.

3. `endpoint` personalizado
   Si defines uno en `config.js`, la app puede usar tu propia API.

Si usas un endpoint propio, debe aceptar:

```json
{
  "text": "Hola, como estas?",
  "source": "es",
  "target": "en"
}
```

Y debe responder con uno de estos formatos:

```json
{
  "translatedText": "Hello, how are you?"
}
```

o:

```json
{
  "translation": "Hello, how are you?"
}
```

o:

```json
{
  "text": "Hello, how are you?"
}
```

## Funcionamiento Offline Parcial

La app no traduce frases nuevas sin internet porque la traduccion sigue dependiendo de servicios web.

Pero si una frase ya fue traducida:

- queda visible en pantalla
- se guarda en `localStorage`
- se puede volver a reproducir con `Reproducir otra vez`

Eso significa que el replay puede seguir funcionando sin internet para traducciones ya obtenidas, siempre que el navegador tenga voz disponible localmente para ese idioma.

## Limitaciones Actuales

- `SpeechRecognition` depende del soporte del navegador.
- No todos los navegadores tienen voces instaladas para todos los idiomas.
- Algunos idiomas como arabe, bengali o urdu pueden traducirse bien pero no reproducirse si no existe una voz local compatible.
- La traduccion offline real de frases nuevas no esta implementada.
- El guardado en Supabase depende de la configuracion correcta de la tabla y politicas RLS.

## Dependencias Reales Del Proyecto

En `package.json`, la dependencia instalada y usada directamente es:

- `@supabase/supabase-js`

El resto del funcionamiento depende de APIs del navegador o servicios web externos.

## Resumen De Lo Que Se Hizo

Durante el desarrollo de este proyecto se implemento:

- una interfaz web simple y funcional
- servidor local para ejecutar la app
- flujo de voz a texto
- traduccion entre multiples idiomas
- reproduccion por voz
- integracion con Supabase
- historial local
- replay de la ultima traduccion
- persistencia local para reutilizar traducciones ya hechas
- mensajes de error mas claros para traduccion, audio y Supabase

## Mejoras Futuras Recomendadas

- agregar boton de reproducir por cada item del historial
- guardar historial tambien en una tabla mas completa en Supabase
- agregar autenticacion de usuarios
- implementar traduccion offline real con un modelo local
- mostrar visualmente que idiomas tienen voz disponible en el navegador
- agregar indicador de conexion online/offline
