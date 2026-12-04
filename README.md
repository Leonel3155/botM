# BotM

BotM es un bot de Discord con su propio **panel web en español** para administrar tu servidor. El bot da la bienvenida a quien entra, publica una pregunta del día para animar la plática, reparte XP y monedas por participar, trae juegos de casino con monedas virtuales, ayuda al staff a moderar y protege el servidor de raids (entradas masivas de cuentas para llenarlo de spam). Desde el panel, que abres en el navegador e inicias sesión con tu cuenta de Discord, configuras todo eso sin escribir comandos y ves estadísticas reales de tu servidor. Todo corre en un solo programa: al arrancarlo se encienden el bot y el panel a la vez.

**Contenido**

- [Qué hace](#qué-hace)
- [Requisitos](#requisitos)
- [Instalación paso a paso (Windows)](#instalación-paso-a-paso-windows)
- [Variables de entorno](#variables-de-entorno)
- [Comandos](#comandos)
- [Problemas comunes](#problemas-comunes)
- [Actualizar BotM](#actualizar-botm)
- [Producción (hosting)](#producción-hosting)
- [Bueno saber](#bueno-saber)
- [Dónde está cada cosa](#dónde-está-cada-cosa)

---

## Qué hace

### 👋 Comunidad

- **Bienvenida**: cuando alguien entra, el bot publica un mensaje con su avatar en el canal que elijas y, si quieres, le da un rol automático (si el servidor pide aceptar las reglas, el rol se da al aceptarlas). El texto se puede personalizar con `{usuario}`, `{nombre}`, `{servidor}` y `{miembros}`. Por seguridad no acepta como rol automático uno con permisos de moderación o administración, y si entran más de 8 personas en un minuto deja de saludar para no inundar el canal.
- **Pregunta del día**: una vez al día, a la hora y en la zona horaria de tu servidor (por defecto `America/Mexico_City`, a las 18:00), publica una pregunta para romper el hielo y abre un hilo para las respuestas. Trae 80 preguntas (videojuegos, música, comida, "¿qué prefieres…?", hipotéticas…) y no repite ninguna hasta usarlas todas, aunque reinicies el bot.
- **`/anuncio`**: publica un anuncio bonito con título, texto, imagen, color y, si quieres, mención a `@everyone`, `@here` o un rol.
- **`/evento`**: crea un evento de Discord (en un canal de voz o en un lugar externo) y lo anuncia con un botón para marcar "Me interesa".

### 🎉 Diversión

- **Interacciones**: `/abrazar`, `/besar`, `/cachetada`, `/acariciar`, `/golpear`, `/morder`, `/saludar`, `/chocar`, `/picar` y `/acurrucar` a alguien con un GIF anime, y cuenta cuántas veces se lo hiciste. `/reaccion` muestra cómo te sientes (feliz, llorar, bailar…). Se apagan en el panel (**Diversión**).
- **Cumpleaños**: cada quien guarda su fecha con `/cumple guardar`. A la hora que elijas (en la zona horaria del servidor) el bot felicita en un canal y, si quieres, da un rol por 24 horas. Quien nació el 29 de febrero celebra el 28 en años no bisiestos.
- **Recordatorios**: `/recordar crear` con tiempos como `10m`, `1h30m` o `2 horas y 30 minutos` (hasta 365 días, 25 por persona). Avisa en el canal y, si no puede, por mensaje directo.
- **Encuestas**: `/encuesta` crea una encuesta nativa de Discord con hasta 10 opciones.
- **Starboard**: cuando un mensaje junta suficientes ⭐ (o el emoji que elijas), el bot lo copia a un canal de "lo mejor". La reacción del propio autor no cuenta, y nunca copia de un canal +18 a uno normal.
- **Confesiones**: `/confesar` publica un mensaje anónimo numerado en el canal que elijas. Pasa por el filtro de palabras. Los admins pueden ver quién escribió una con `/confesion autor`, y eso queda en el registro.

### 🎭 Autorroles

- Desde el panel (**Autorroles**) armas un mensaje con un botón por rol y el bot lo publica en el canal que elijas. Quien pulsa un botón se pone ese rol, y si lo vuelve a pulsar se lo quita. Los botones siguen funcionando aunque reinicies el bot.
- Hasta 25 roles por panel y 25 paneles por servidor. Cada botón lleva el texto que quieras y, si quieres, un emoji.
- Opción **Solo un rol a la vez** (para colores o regiones): al elegir uno, el bot quita el otro rol de ese panel.
- Por seguridad no reparte roles con permisos de moderación o administración, y solo puedes poner roles que estén por debajo del tuyo. El rol del bot tiene que estar **por encima** de esos roles.

### 📊 Niveles y prestigio

- Cada mensaje da entre 15 y 25 XP (solo cuenta un mensaje por minuto por persona, así el spam no sirve). Cada nivel pide 10 % más XP que el anterior.
- Al subir de nivel se ganan monedas (nivel² × 50) y boletos si la economía está prendida, y el bot lo anuncia en el chat (puedes apagar esos avisos en el panel).
- **XP por voz** (opcional, en el panel): 5 XP por minuto en un canal de voz con al menos otra persona, sin estar ensordecido ni en el canal AFK.
- Desde el nivel 100 se puede usar `/prestige`: vuelves al nivel 1 y ganas +10 % de XP por mensaje en cada prestigio (máximo +100 %).

### 💰 Economía y juegos

- Monedas virtuales con cartera y banco (lo del banco no te lo pueden robar). Se ganan platicando, con `/daily`, `/work`, `/crime`… y se pueden regalar, depositar o intentar robar.
- `/daily` da un bono por racha: +5 % por cada día seguido después del primero, hasta +50 %.
- Juegos: blackjack, tragamonedas, ruleta europea, dado y ruleta rusa.
- **Tienda**: los artículos se crean solo desde el panel (**Tienda**): nombre, emoji, precio, unidades (o sin límite) y, si quieres, un rol que se da al comprarlo. Se compra con `/comprar` usando la cartera; los artículos sin rol se guardan en `/inventario`. Un artículo con rol se compra una sola vez y, si el bot no puede dar el rol, no cobra.
- Comandos de administración para dar, quitar o reiniciar monedas.
- Puedes apagar toda la economía desde el panel: los comandos avisan que está desactivada y la gente solo gana XP.
- También se juntan boletos de lotería, pero **todavía no hay sorteos**: por ahora solo se acumulan.
- **Fichas**: en un servidor de Discord puedes hacer que el saldo sea el del servidor de Minecraft (plugin Fichas), con lotería semanal, volados entre personas y una tienda que entrega cosas dentro del juego. Ver [Fichas](#fichas-la-economía-del-servidor-de-minecraft).

### 🔨 Moderación

- `/clear`, `/kick`, `/ban` (también a alguien que ya se fue, con su ID), `/mute` (con el aislamiento temporal de Discord, hasta 1 semana), `/unmute`, `/lockdown` (bloquea el canal y al desbloquear deja los permisos como estaban) y `/warn` / `/warnings`.
- Cada comando pide su propio permiso de Discord, y nadie puede usarlos contra alguien con un rol igual o más alto que el suyo (el dueño del servidor sí).
- Cada acción queda guardada y la ves en el panel, en **Moderación**, donde también puedes quitar una advertencia. `/clearwarns` borra todas las de alguien.

### 🤖 Moderación automática

Se configura en el panel, en **Moderación automática**:

- **Registro del servidor**: manda a un canal lo que pasa (mensajes borrados y editados, quién entra y sale, cambios de roles y las acciones de moderación). Eliges qué eventos.
- **Filtro de palabras**: borra mensajes con palabras prohibidas (entiende acentos y trucos como `p3nd3j0`; `*palabra` atrapa todo lo que empiece así), invitaciones de Discord y, si quieres, cualquier enlace. Puedes eximir roles y hacer que cada borrado cuente como advertencia.
- **Castigos automáticos**: al llegar a cierto número de advertencias aísla, expulsa o banea solo. Las reglas se editan en el panel (por defecto: 3 advertencias = aislar 1 hora, 5 = expulsar).

### 🔞 Contenido +18

- `/nsfw` publica una ilustración anime para adultos (de waifu.pics, en categorías fijas; no se puede buscar por etiquetas).
- **Doble candado**: solo funciona si un admin lo prende en el panel (**Contenido +18**) y elige el canal, **y** ese canal está marcado en Discord como "con restricción de edad". Si falta cualquiera de las dos, no publica nada. Discord además esconde el comando en los canales normales.
- Cada imagen queda registrada (quién la pidió, dónde y cuándo) y la ves en el panel.

### 🛡️ Anti-raid

- Detecta cuando entran muchas cuentas en pocos segundos (por defecto 8 en 15 s) y activa el "modo raid" por unos minutos.
- Tú eliges qué hacer: solo avisar al staff, subir el nivel de verificación del servidor al máximo, o lockdown (verificación al máximo y expulsar a quien entre mientras dure).
- Avisa en el canal que elijas (si no eliges, en el canal de moderación o un canal privado de logs del staff; si no hay ninguno, por mensaje directo al dueño).
- Se configura con `/antiraid` o desde el panel, en **Seguridad**, donde también ves el historial de raids. Si el bot se reinicia en pleno modo raid, lo retoma.

### 💬 Comandos personalizados

- Desde el panel creas respuestas propias: si alguien escribe `&reglas` (con el prefijo de tu servidor), el bot responde el texto que guardaste.
- Variables: `{usuario}`, `{nombre}`, `{servidor}`, `{canal}` y `{miembros}`. Hasta 50 por servidor, con una espera de 5 segundos por persona.
- Nunca mencionan a `@everyone`, `@here` ni a roles, y no pueden usar nombres de comandos del bot (como `bal` o `help`).

### 🌐 Redes (noticias y Reddit)

- **Noticias:** feeds que publican cada noticia nueva como tarjeta (título, resumen, imagen si la hay y enlace). Pueden salir de una sección de Google Noticias (México, Mundo, Tecnología, Deportes…), de un tema que escribas (por ejemplo "videojuegos") o de cualquier sitio o canal de YouTube con RSS: pegas la página y el bot encuentra su RSS. No hace falta ninguna clave. Revisa cada 10 a 1440 minutos, publica como mucho 2 noticias por turno (las más nuevas), nunca repite y no publica nada de más de 3 días (salvo la primera vez, que publica la más reciente para que veas cómo queda).
- **Reddit:** feeds que comparten imágenes de un subreddit en un canal cada cierto tiempo (de 1 a 1440 minutos). Solo imágenes subidas a Reddit; en subreddits normales se salta lo que Reddit marca como NSFW (no uses subreddits para adultos). Con [claves de Reddit](#claves-de-reddit-para-que-los-memes-sigan-después-del-13-de-noviembre) usa la API oficial; sin ellas lee el RSS público, que Reddit apaga el 13 de noviembre de 2026.
- Hasta 10 feeds por servidor, sumando los dos tipos.
- Twitter/X no está disponible: X cobra por leer publicaciones, así que el bot no publica nada de ahí.

### 🖥️ Panel web

Inicias sesión con Discord y solo ves los servidores donde eres dueño o tienes **Administrador** o **Gestionar servidor**. Secciones:

| Sección | Para qué sirve |
| --- | --- |
| **Resumen** | Estado del bot, números del servidor, cómo van la bienvenida, la pregunta del día y el anti-raid, top de niveles y últimas acciones de moderación. |
| **Estadísticas** | Gráficas de cómo se reparten los niveles, quién tiene más monedas, y la moderación y las alertas de raid de los últimos 30 días. |
| **Servidores** | Elige con qué servidor trabajar e invita al bot a los que todavía no lo tienen. |
| **Bienvenida y pregunta del día** | Canal, mensaje y rol de bienvenida (con prueba); canal, hora y zona de la pregunta del día (con "publicar ahora"). |
| **Niveles** | Ranking, cómo se reparten los niveles, reglas de XP, el interruptor de avisos al subir de nivel y el de XP por voz. |
| **Diversión** | Interacciones, cumpleaños, starboard y confesiones. |
| **Autorroles** | Crear, editar y borrar los mensajes con botones para ponerse roles. |
| **Economía** | Ranking de monedas, totales y el interruptor para prender o apagar la economía. |
| **Tienda** | Agregar, editar, pausar y borrar los artículos que se compran con monedas. |
| **Redes sociales** | Crear, editar, pausar y borrar feeds de noticias y de Reddit. |
| **Moderación** | Historial de lo que hizo el staff con los comandos del bot, y quitar advertencias. |
| **Moderación automática** | Registro del servidor, filtro de palabras y castigos automáticos. |
| **Contenido +18** | Prender `/nsfw`, elegir los canales +18 donde se permite y ver lo último que se publicó. |
| **Seguridad** | Prender y configurar el anti-raid, terminar un modo raid y ver el historial. |
| **Comandos personalizados** | Crear, editar, activar y borrar tus comandos. |
| **Canales** | Canal de bienvenida, canal por defecto para noticias y Reddit, y canal de moderación (donde llegan las alertas de raid). |
| **Ajustes** | Prefijo de los comandos (por defecto `&`), tu cuenta (cerrar sesión) y el estado del bot. |

---

## Requisitos

- **Windows 10 u 11** (también funciona en Mac y Linux, pero esta guía usa Windows).
- **Node.js 20.11 o más nuevo.** Lo más fácil es instalar la versión **LTS** que te ofrezca nodejs.org.
- **Git**, para descargar y actualizar el proyecto (si prefieres, puedes bajar el ZIP desde GitHub).
- **Nada para la base de datos.** BotM trae su propia base de datos (un PostgreSQL dentro del programa) y la crea solo en una carpeta de tu computadora. Si prefieres una en la nube, como [Neon](https://neon.tech), o tu propio PostgreSQL, también se puede: mira el [paso 3](#3-la-base-de-datos-no-hace-falta-hacer-nada).
- **Una cuenta de Discord** y un servidor donde seas dueño o administrador.

Necesitas unos 30 minutos. No hace falta pagar nada.

---

## Instalación paso a paso (Windows)

Todo se hace desde el navegador y desde **PowerShell** (búscalo en el menú Inicio).

### 1. Instala Node.js y Git

1. Entra a [nodejs.org](https://nodejs.org), descarga el instalador **LTS** para Windows (el archivo `.msi`) e instálalo con las opciones por defecto. La casilla de "herramientas adicionales" (Chocolatey) no hace falta.
2. Entra a [git-scm.com](https://git-scm.com/download/win), descarga **Git for Windows** e instálalo con las opciones por defecto.

   (Si te gusta usar `winget`, también sirve: `winget install OpenJS.NodeJS.LTS` y `winget install Git.Git`.)
3. **Cierra y vuelve a abrir PowerShell** y comprueba que todo quedó instalado:

   ```powershell
   node -v
   npm -v
   git --version
   ```

   `node -v` debe mostrar `v20.11` o un número mayor (por ejemplo `v22.x.x`).

> Si `npm -v` muestra un error en rojo que dice que **la ejecución de scripts está deshabilitada**, mira [este problema](#npm-no-funciona-en-powershell-ejecución-de-scripts-deshabilitada).

### 2. Descarga el proyecto

En PowerShell, ve a la carpeta donde quieras guardarlo (por ejemplo Documentos) y clónalo:

```powershell
cd $HOME\Documents
git clone https://github.com/Leonel3155/botM.git
cd botM
```

Si el repositorio es privado, Git abrirá una ventana para que inicies sesión en GitHub. A partir de aquí, **todos los comandos se ejecutan dentro de la carpeta `botM`**. Un truco: en el Explorador de archivos, abre la carpeta, haz clic derecho en un espacio vacío y elige **Abrir en Terminal** (en Windows 10: Shift + clic derecho → **Abrir la ventana de PowerShell aquí**).

### 3. La base de datos: no hace falta hacer nada

BotM guarda los niveles, las monedas y los ajustes en **su propia base de datos**: un PostgreSQL que viene dentro de BotM y se guarda en una carpeta de tu computadora. **No tienes que instalar ni crear nada.** La primera vez que arrancas BotM crea la carpeta y las tablas solo (tarda unos segundos), y cuando lo actualizas pone las tablas al día al arrancar. Para eso deja `DATABASE_URL` **vacía** en el `.env` (paso 5).

**Dónde queda la carpeta.** BotM la escribe en la consola al arrancar, en la línea `📁 Carpeta de la base de datos: …`:

- Normalmente es la carpeta `data` dentro del proyecto (`botM\data`).
- **Si el proyecto está dentro de OneDrive** (pasa si lo pusiste en el Escritorio o en Documentos y OneDrive les hace copia de seguridad), o dentro de Dropbox, Google Drive o iCloud Drive, BotM la guarda **fuera de la nube**, en `%LOCALAPPDATA%\BotM\data` (algo como `C:\Users\tu_usuario\AppData\Local\BotM\data`; si pegas `%LOCALAPPDATA%\BotM\data` en la barra de direcciones del Explorador, se abre). Esos programas bloquean y vuelven a subir los archivos mientras BotM los usa, y eso puede dañar la base de datos. Esa carpeta no depende de dónde esté el proyecto: **todas las copias del proyecto que tengas dentro de OneDrive usan la misma** (los mismos datos). Para una copia de prueba con datos aparte, ponle otro `DATABASE_DIR` en su `.env`.
- Si prefieres otra carpeta, ponla en `DATABASE_DIR` en el `.env` (por ejemplo `DATABASE_DIR=C:\BotM\datos`). Esa manda siempre; solo no elijas una carpeta de OneDrive.

**Bueno saber:**

- **Una sola ventana a la vez.** Solo una copia de BotM puede usar la carpeta. Si abres otra (o otra copia del proyecto que use la misma carpeta), se cierra sola con `❌ BotM ya está abierto en otra ventana…`.
- **Ciérralo con Ctrl + C** (o cerrando la ventana): BotM termina lo que estaba guardando y cierra la base de datos bien. Lo que ya se guardó no se pierde aunque se cierre de golpe, pero un apagón o un cuelgue de Windows sí pueden dañar la carpeta: por eso conviene tener respaldos.
- **Respaldos automáticos:** BotM guarda solo **una copia al día** de su base, a las 4:30 (o en cuanto arranca, si la computadora estaba apagada a esa hora), en la carpeta `respaldos` que queda junto a la de la base, y deja las últimas 7. La hace sin apagarse y la copia sale entera; en la consola sale `💾 Respaldo de la base de datos guardado en …`. Con `RESPALDOS_CARPETA`, `RESPALDOS_DIAS` y `RESPALDOS_HORA` en el `.env` cambias la carpeta (mejor en otro disco o un USB), cuántas guarda y la hora.
- **Nunca copies ni reemplaces la carpeta de la base con BotM abierto** (esa copia puede salir dañada), y no borres archivos sueltos de adentro. Borrar la carpeta borra todos los niveles, monedas y ajustes. Con BotM cerrado sí puedes copiar la carpeta entera a otro lado.
- **Volver a un respaldo:** cierra BotM, cámbiale el nombre a la carpeta de la base (por ejemplo de `data` a `data-anterior`) y, en la carpeta del proyecto, ejecuta (con la ruta de tu respaldo y la carpeta de tu base, la de la línea `📁`):

  ```powershell
  node scripts/restaurar-respaldo.mjs "D:\Respaldos\BotM\botm-2026-12-05_0430.tar.gz" data
  ```

  Cuando diga `✅ Respaldo restaurado`, vuelve a abrir BotM. Si algo sale mal, borra la carpeta nueva y devuélvele su nombre a la anterior.
- Ocupa unos 40 MB recién creada y crece poco a poco.

#### Opcional: usar otra base de datos (Neon, PostgreSQL, Supabase…)

Solo hace falta si vas a tener BotM en un hosting sin disco permanente (mira [Producción](#producción-hosting)) o si ya tenías BotM con otra base y quieres seguir usándola. Si pones una dirección en `DATABASE_URL`, BotM usa esa base en lugar de la suya (no copia los datos de una a otra).

Elige **una** de estas opciones; al final de cualquiera tendrás una dirección (la *connection string*) que va en `DATABASE_URL`. Es secreta: tiene la contraseña de tu base.

BotM decide solo cómo conectarse: si la dirección es de Neon (termina en `.neon.tech`) usa el controlador de Neon, y con cualquier otra usa el controlador normal de PostgreSQL. No tienes que configurar nada más.

> ¿Ya tenías BotM corriendo con otra base y quieres conservar niveles, monedas y ajustes? Usa la connection string de **esa** base y lee con calma el paso 6.

#### Opción A: Neon (en la nube, gratis; la más fácil)

1. Crea una cuenta en [neon.tech](https://neon.tech) (puedes entrar con Google o GitHub).
2. Crea un proyecto (por ejemplo `botm`) y elige la región más cercana a donde vaya a correr el bot.
3. En el panel del proyecto pulsa **Connect** y copia la **connection string**. Se ve más o menos así:

   ```text
   postgresql://usuario:contrasena@ep-algo-123456.us-east-2.aws.neon.tech/neondb?sslmode=require
   ```

   Guárdala: es tu `DATABASE_URL`.

#### Opción B: PostgreSQL instalado en tu computadora (Windows)

1. Entra a [postgresql.org/download/windows](https://www.postgresql.org/download/windows/), pulsa **Download the installer** (el de EDB) y descarga la versión más nueva.
2. Instálalo con las opciones por defecto. Te pedirá una **contraseña para el usuario `postgres`**: invéntala y apúntala. Deja el puerto en **5432**. Al terminar puedes cerrar *Stack Builder* sin instalar nada.
3. Abre **SQL Shell (psql)** desde el menú Inicio. Pulsa Enter en cada pregunta (`Server`, `Database`, `Port`, `Username`) y escribe tu contraseña cuando la pida (no se ve mientras escribes). Si sale un aviso sobre *code page*, ignóralo. Crea la base con:

   ```sql
   CREATE DATABASE botm;
   ```

   Debe responder `CREATE DATABASE`. Escribe `\q` y Enter para salir.
4. Tu `DATABASE_URL` queda así (cambia `TU_CONTRASENA` por la del paso 2):

   ```text
   postgresql://postgres:TU_CONTRASENA@localhost:5432/botm
   ```

   Sin `?sslmode=require` al final: un PostgreSQL en tu computadora no lo necesita.

PostgreSQL queda como un servicio de Windows que arranca solo con la computadora. Si alguna vez BotM dice que nadie responde en la base, búscalo en **Servicios** (se llama `postgresql-x64-…`) e inícialo.

#### Opción C: Supabase, Railway, Docker u otro proveedor

Copia la connection string (URI) que te da el proveedor:

- **Supabase**: botón **Connect** → la de **Session pooler** (la *Direct connection* solo funciona si tu internet tiene IPv6). Cambia `[YOUR-PASSWORD]` por la contraseña de tu base.
- **Railway**: en el servicio de PostgreSQL, pestaña **Variables**, la `DATABASE_PUBLIC_URL` (la `DATABASE_URL` de Railway solo funciona para programas que corren dentro de Railway).
- **Docker**: `docker run --name botm-db -e POSTGRES_PASSWORD=TU_CONTRASENA -e POSTGRES_DB=botm -p 5432:5432 -d postgres:16` y usa `postgresql://postgres:TU_CONTRASENA@localhost:5432/botm`.

Si al conectar sale `self-signed certificate in certificate chain`, cambia `sslmode=require` por `sslmode=no-verify` al final de la dirección (la conexión sigue cifrada, solo no se comprueba el certificado del proveedor).

> **Contraseñas con símbolos:** si tu contraseña tiene `@`, `:`, `/`, `#`, `?` o `%`, en la dirección hay que escribirlos codificados (`@` → `%40`, `:` → `%3A`, `/` → `%2F`, `#` → `%23`, `?` → `%3F`, `%` → `%25`). Lo más fácil es usar una contraseña de solo letras y números.

### 4. Crea la aplicación en Discord Developer Portal

1. Entra a [discord.com/developers/applications](https://discord.com/developers/applications) y pulsa **New Application**. Ponle nombre (por ejemplo `BotM`) y acepta.
2. En **General Information** copia el **Application ID** (un número largo). Va en `DISCORD_CLIENT_ID` y en `VITE_DISCORD_CLIENT_ID`.
3. En **Bot**:
   - Pulsa **Reset Token** y copia el token. Va en `DISCORD_TOKEN`. **Es secreto**: si alguien lo ve, vuelve a pulsar Reset Token.
   - En **Privileged Gateway Intents** activa **Server Members Intent** y **Message Content Intent**, y pulsa **Save Changes**. Son obligatorios: sin ellos el bot no puede conectarse. (Presence Intent no hace falta.)
   - Deja **apagado** "Requires OAuth2 Code Grant".
   - "Public Bot" es opcional: si lo apagas, solo tú puedes invitar al bot. (Si Discord no te deja apagarlo, primero ve a **Installation** y en *Install Link* elige *None*.)
4. En **OAuth2**:
   - En **Client Secret** pulsa **Reset Secret** y cópialo. Va en `DISCORD_CLIENT_SECRET`. También es secreto.
   - En **Redirects** pulsa **Add Redirect**, pega **exactamente** esta URL y guarda los cambios:

     ```text
     http://localhost:5000/auth/discord/callback
     ```

     El servidor arma esa dirección como `APP_URL` + `/auth/discord/callback`. Si cambias `APP_URL` o `PORT`, cambia también este redirect para que coincidan letra por letra (`localhost` no es lo mismo que `127.0.0.1`, ni `http` que `https`).

### 5. Configura los archivos `.env`

BotM usa **dos** archivos de configuración. Créalos a partir de los ejemplos (así no terminan llamándose `.env.txt` por accidente):

```powershell
Copy-Item .env.example .env
Copy-Item client\.env.example client\.env
notepad .env
```

Llena el `.env` (el de la carpeta principal) con lo que copiaste, sin comillas ni espacios alrededor del `=`:

```dotenv
DISCORD_TOKEN=el_token_del_bot
DISCORD_CLIENT_ID=tu_application_id
DISCORD_CLIENT_SECRET=el_client_secret
DATABASE_URL=
SESSION_SECRET=una_clave_aleatoria_larga
APP_URL=http://localhost:5000
FRONTEND_URL=http://localhost:5000
PORT=5000
```

Deja `DATABASE_URL` vacía para que BotM use su propia base de datos (paso 3). Solo si elegiste otra base, pega ahí su connection string.

Para `SESSION_SECRET` genera una clave aleatoria con este comando y pega el resultado:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

**Recomendado mientras pruebas:** pon en `DISCORD_DEV_GUILD_ID` el ID de tu servidor y los comandos aparecerán al instante (si no, Discord puede tardar en mostrarlos). Ojo: mientras esté puesto, con `npm run dev` los comandos solo aparecen en ese servidor (o en los que pongas, separados por comas). Para copiar el ID: en Discord ve a **Ajustes de usuario → Avanzado** y activa **Modo desarrollador**; luego clic derecho en el ícono de tu servidor → **Copiar ID del servidor**.

Guarda y cierra el Bloc de notas. Después abre el otro archivo:

```powershell
notepad client\.env
```

y pon tu Application ID (el mismo número que `DISCORD_CLIENT_ID`):

```dotenv
VITE_DISCORD_CLIENT_ID=tu_application_id
```

Con esto funciona el botón **Invitar bot** del panel. En [Variables de entorno](#variables-de-entorno) está la lista completa de qué es cada cosa.

> Cada vez que cambies un `.env`, detén el programa (Ctrl + C en PowerShell) y vuelve a arrancarlo para que tome los cambios.

### 6. Instala las dependencias y crea las tablas

```powershell
npm install
```

`npm install` descarga todo lo que necesita el proyecto (crea la carpeta `node_modules`). Tarda unos minutos y es normal que muestre avisos amarillos (`warn` / `deprecated`).

- **Con la base de datos de BotM (`DATABASE_URL` vacía) no hay que hacer nada más:** las tablas se crean solas la primera vez que arranca (paso 7).
- **Si usas otra base (`DATABASE_URL`)**, crea las tablas con:

  ```powershell
  npm run db:push
  ```

  Lee `DATABASE_URL` del `.env`. Con una base **nueva** no pregunta nada y termina con `[✓] Changes applied`. Si lo vuelves a correr y no hay nada que cambiar, dice `[i] No changes detected`: también está bien.

`npm run db:push` también sirve con la base de datos de BotM, pero solo con BotM cerrado, y casi nunca hace falta: solo si BotM te lo pide al arrancar (cuando una actualización trae un cambio que podría borrar datos y prefiere no hacerlo solo).

**Si usas una base que ya tenía datos de una versión anterior de BotM, o si BotM te pidió ejecutar `npm run db:push`**, puede hacerte preguntas en inglés. Te mueves con las flechas ↑ ↓ y eliges con Enter:

| Si pregunta… | Elige | Por qué |
| --- | --- | --- |
| `You're about to add custom_commands_guild_name_unique unique constraint to the table… Do you want to truncate custom_commands table?` | **`No, add the constraint without truncating the table`** | "Truncate" **borraría todos tus comandos personalizados**. Solo se agrega una regla para que no haya dos comandos con el mismo nombre. |
| `You're about to delete music_queue table with N items` … `Do you still want to push changes?` (y es la **única** tabla de la lista) | **`Yes, I want to remove 1 table`** | Es la cola de la música vieja. La música ya no existe en BotM y nada usa esa tabla. |
| `Is … table created or renamed from another table?` (o lo mismo con `column`) | La opción que empieza con **`+`** (*create*) | Son tablas o columnas nuevas, no renombradas. |
| Cualquier otra cosa que diga que va a borrar (`delete`, `remove`) otra tabla o columna, o `truncate` | **`No, abort`** | Así no se pierde nada. Pide ayuda antes de seguir (y mira [Problemas comunes](#npm-run-dbpush-falla)). |

### 7. Arranca BotM

```powershell
npm run dev
```

En la consola deberías ver, entre otras, estas líneas (el orden puede variar un poco):

```text
🗄️ Base de datos: integrada (PGlite, PostgreSQL dentro de BotM; no hace falta instalar nada)
📁 Carpeta de la base de datos: C:\Users\tu_usuario\AppData\Local\BotM\data
🆕 Creando la base de datos por primera vez (tarda unos segundos)…
✅ Base de datos creada con sus tablas (36 cambios)
… [express] serving on 127.0.0.1:5000
🖥️ Panel web listo en http://localhost:5000
✅ Base de datos lista
✅ … comandos de barra registrados …
🤖 Bot de Discord listo como BotM#1234
```

Las líneas `🆕 Creando…` y `✅ Base de datos creada…` salen solo la primera vez, y la carpeta depende de dónde esté tu proyecto (paso 3). Con `DATABASE_URL` la primera línea dice `controlador PostgreSQL estándar (node-postgres)` (o `controlador de Neon (WebSocket)` con Neon), no sale la línea 📁 y en vez de `✅ Base de datos lista` dice `✅ Conectado a la base de datos`. Si alguna línea sale con ❌, mira [Problemas comunes](#problemas-comunes): el mensaje dice qué falta. El panel se abre aunque el bot o la base de datos fallen, para que veas el error con calma.

Si Windows pregunta si permites que Node.js use la red, basta con **Redes privadas** (para usar el panel en tu computadora ni siquiera hace falta).

**Deja esa ventana de PowerShell abierta**: si la cierras (o pulsas Ctrl + C), el bot y el panel se apagan.

### 8. Invita al bot y entra al panel

1. Abre [http://localhost:5000](http://localhost:5000) en el navegador. Usa exactamente la misma dirección que pusiste en `APP_URL`.
2. Pulsa **Iniciar sesión con Discord** y acepta. El panel solo pide ver tu perfil y tu lista de servidores (`identify` y `guilds`).
3. Ve a **Servidores** y pulsa **Invitar bot** en tu servidor. Discord te muestra los permisos que pide el bot: acepta.

   Si el botón está gris es que falta `VITE_DISCORD_CLIENT_ID` en `client\.env` (y reiniciar `npm run dev`). También puedes invitarlo a mano con este enlace, cambiando `TU_APPLICATION_ID`:

   ```text
   https://discord.com/oauth2/authorize?client_id=TU_APPLICATION_ID&scope=bot+applications.commands&permissions=1486330784886
   ```

   Ese número de permisos es el mismo que arma el panel e incluye: Ver canales, Enviar mensajes, Enviar mensajes en hilos, Crear hilos públicos, Crear hilos privados, Insertar enlaces, Adjuntar archivos, Leer el historial de mensajes, Añadir reacciones, Usar emojis externos, Mencionar @everyone, @here y todos los roles, Gestionar mensajes, Gestionar canales, Gestionar roles, Gestionar servidor, Gestionar eventos, Expulsar miembros, Banear miembros, Aislar temporalmente a miembros, Conectar y Hablar. (Conectar y Hablar no son para música: Discord pide Conectar para crear eventos en canales de voz con `/evento`, y el `/mute` de versiones viejas los usaba con el rol "Muteado".)
4. En Discord, ve a **Ajustes del servidor → Roles** y arrastra el rol del bot **por encima** del rol de bienvenida y de los roles de las personas que quieras poder expulsar, banear o silenciar. Si no, Discord no lo deja.
5. De vuelta en el panel, elige tu servidor y configura lo que quieras: **Canales**, **Bienvenida y pregunta del día**, **Seguridad**… En Discord escribe `/` para ver los comandos del bot. Para revisar que todo esté bien, usa `/selftest` (solo administradores).

¡Listo! 🎉

---

## Variables de entorno

Los ejemplos con todos los valores y comentarios están en [`.env.example`](.env.example) y [`client/.env.example`](client/.env.example). Nunca compartas tus `.env` ni los subas a GitHub (ya están en `.gitignore`).

**Archivo `.env` (carpeta principal):**

| Variable | ¿Obligatoria? | Qué es |
| --- | --- | --- |
| `DISCORD_TOKEN` | Sí | Token del bot (Developer Portal → Bot → Reset Token). Secreto. |
| `DISCORD_CLIENT_ID` | Sí | Application ID (Developer Portal → General Information). Se usa para registrar los comandos y para el login del panel. |
| `DISCORD_CLIENT_SECRET` | Sí | Client Secret (Developer Portal → OAuth2). Lo usa el login del panel. Secreto. |
| `DATABASE_URL` | No | Déjala vacía para usar la base de datos de BotM (recomendado). Ponla solo para usar otra base PostgreSQL: la connection string de Neon, una instalada en tu computadora, Supabase, Railway… (ver el [paso 3](#3-la-base-de-datos-no-hace-falta-hacer-nada)). Secreta. |
| `RESPALDOS_CARPETA` | No | Carpeta de los respaldos diarios de la base de BotM (solo sin `DATABASE_URL`). Por defecto, `respaldos` junto a la carpeta de la base. Mejor en otro disco (por ejemplo `D:\Respaldos\BotM`). |
| `RESPALDOS_DIAS` | No | Cuántos respaldos diarios guardar (los más nuevos). Por defecto 7; `0` apaga los respaldos. |
| `RESPALDOS_HORA` | No | Hora del respaldo diario, en la hora de la computadora (por defecto `04:30`). Si a esa hora estaba apagada, el respaldo se hace al arrancar. |
| `DATABASE_DIR` | No | Carpeta de la base de datos de BotM (solo sin `DATABASE_URL`). Por defecto, la carpeta `data` del proyecto; si el proyecto está dentro de OneDrive, Dropbox, Google Drive o iCloud Drive, `%LOCALAPPDATA%\BotM\data` (en Mac y Linux, `~/.local/share/botm/data`), la misma para todas las copias del proyecto que estén en la nube. Una ruta relativa cuenta desde la carpeta del proyecto (BotM deja dentro un `.gitignore` para que la base nunca se suba a GitHub). Escríbela sin comillas. |
| `AUTO_UPDATE` | No | Con `1`, BotM instala solo las versiones nuevas de GitHub (revisa al arrancar y cada 6 horas) y se reinicia. Sin ella solo avisa en la consola y tú usas `/actualizar ahora`. |
| `SESSION_SECRET` | Sí | Clave aleatoria para firmar las sesiones del panel. Sin ella el programa no arranca; usa al menos 32 caracteres. |
| `APP_URL` | Recomendada | Dirección pública del servidor, sin `/` al final. Por defecto `http://localhost:` + `PORT`. Discord vuelve del login a `APP_URL/auth/discord/callback`. |
| `FRONTEND_URL` | Recomendada | Dirección del panel. Pon lo mismo que en `APP_URL` (el panel y el servidor van juntos). Por defecto, igual que `APP_URL`. |
| `PORT` | No | Puerto donde escucha el servidor. Por defecto `5000`. |
| `DISCORD_DEV_GUILD_ID` | No | ID de tu servidor de pruebas (o varios separados por comas). Con `npm run dev` los comandos se registran ahí al instante. Con `npm start`, si sigue puesto, el bot registra los comandos globales y borra las copias de prueba de esos servidores. |
| `DEV_BYPASS_AUTH` | No | Solo para desarrollo: con `1` aparece `/auth/dev-login`, que entra al panel **sin Discord** y deja ver todos los servidores del bot. Solo funciona con `npm run dev` y desde la misma computadora, entrando por `http://localhost`. Nunca lo actives en un servidor público. |
| `HOST` | No | Dirección de red donde escucha el servidor. Por defecto, con `npm run dev` solo se puede abrir desde tu computadora (`127.0.0.1`) y con `npm start` desde cualquier lado (`0.0.0.0`). Pon `HOST=0.0.0.0` si quieres abrir el panel de desarrollo desde tu celular en la misma red. |
| `DATABASE_DRIVER` | No | Fuerza el controlador de la base: `pglite` (la base de datos de BotM), `neon` o `pg`. Sin ella se elige solo: `pglite` si `DATABASE_URL` está vacía, `neon` si es de Neon (`….neon.tech`) y `pg` (PostgreSQL normal) con cualquier otra. `pg` también funciona con Neon; `pglite` usa la base de BotM aunque haya `DATABASE_URL`. Casi nunca hace falta. |
| `DB_POOL_MAX` | No | Solo con `DATABASE_URL`: conexiones a la base abiertas a la vez (por defecto `10`). Déjalo así. |
| `DB_CONNECTION_TIMEOUT_MS` | No | Solo con `DATABASE_URL`: cuánto esperar al abrir una conexión antes de dar error, en milisegundos (por defecto `10000`). |
| `DB_IDLE_TIMEOUT_MS` | No | Solo con `DATABASE_URL`: cierra las conexiones que llevan este tiempo sin usarse, en milisegundos (por defecto `30000`). |
| `DB_STATEMENT_TIMEOUT_MS` | No | Tiempo máximo de cada consulta con `DATABASE_URL`, o de cada transacción con la base de datos de BotM, en milisegundos (por defecto `30000`; `0` = sin límite). |
| `GLOBAL_CONCURRENCY` | No | Cuántas tareas del bot pueden correr a la vez (por defecto `50`). Déjalo así. |
| `GLOBAL_TIMEOUT_MS` | No | Tiempo máximo de cada tarea del bot en milisegundos (por defecto `120000`). Déjalo así. |
| `TWITTER_BEARER_TOKEN` / `X_BEARER_TOKEN` | No | No se usan: Twitter/X está desactivado. |
| `REDDIT_CLIENT_ID` / `REDDIT_CLIENT_SECRET` | No | Claves de tu app de Reddit. Con ellas los feeds de Reddit usan la API oficial y siguen funcionando después del 13 de noviembre de 2026; sin ellas leen el RSS público, que ese día se apaga. Ver [Claves de Reddit](#claves-de-reddit-para-que-los-memes-sigan-después-del-13-de-noviembre). |
| `REDDIT_USERNAME` | No | Tu usuario de Reddit (sin `u/`). Reddit pide que las apps lo digan al conectarse. |

`NODE_ENV` no va en el `.env`: `npm run dev` usa `development` y `npm start` usa `production` solos.

**Archivo `client/.env` (panel):**

| Variable | ¿Obligatoria? | Qué es |
| --- | --- | --- |
| `VITE_DISCORD_CLIENT_ID` | Recomendada | El mismo Application ID. Sirve para el botón **Invitar bot**. Es un dato público: termina dentro del panel que descarga el navegador, así que **aquí nunca pongas secretos**. Se lee al arrancar `npm run dev` o al hacer `npm run build`. |

---

## Comandos

Todos los comandos funcionan solo dentro de un servidor (no por mensaje directo). Los que tienen 🔒 solo los ven y usan quienes tienen ese permiso en Discord; como dueño del servidor puedes cambiarlo en **Ajustes del servidor → Integraciones → BotM**. Además, el bot hace su propia revisión cada vez que alguien los usa.

Las opciones entre `< >` son obligatorias y las de `[ ]` opcionales.

### Comunidad

| Comando | Qué hace | Quién |
| --- | --- | --- |
| `/bienvenida canal <canal>` | Elige el canal donde se da la bienvenida. | 🔒 Gestionar servidor |
| `/bienvenida mensaje [texto]` | Cambia el texto de bienvenida (vacío = el predeterminado). Usa `{usuario}`, `{nombre}`, `{servidor}`, `{miembros}` y `\n` para saltos de línea. | 🔒 Gestionar servidor |
| `/bienvenida rol [rol]` | Rol automático al entrar (vacío = ninguno). No acepta roles con permisos de moderación. | 🔒 Gestionar servidor + Gestionar roles |
| `/bienvenida activar` · `/bienvenida desactivar` | Prende o apaga la bienvenida. | 🔒 Gestionar servidor |
| `/bienvenida probar [publicar]` | Vista previa con tu usuario y revisión de permisos (con `publicar` la manda al canal). | 🔒 Gestionar servidor |
| `/pregunta-del-dia canal <canal> [hilo]` | Canal de la pregunta del día y si abre un hilo para responder. | 🔒 Gestionar servidor |
| `/pregunta-del-dia hora <hora>` | Hora de publicación, de 0 a 23, en la hora del servidor (por defecto 18). | 🔒 Gestionar servidor |
| `/pregunta-del-dia zona <zona>` | Zona horaria del servidor, p. ej. `America/Mexico_City`, `America/Bogota`, `Europe/Madrid` (también entiende `CDMX`, `Colombia`, `España`…). También la usa `/evento`. | 🔒 Gestionar servidor |
| `/pregunta-del-dia activar` · `/pregunta-del-dia desactivar` | Prende o apaga la pregunta del día. | 🔒 Gestionar servidor |
| `/pregunta-del-dia ahora` | Publica una pregunta en este momento (cuenta como la de hoy). | 🔒 Gestionar servidor |
| `/pregunta-del-dia estado` | Muestra la configuración y cuándo sale la siguiente. | 🔒 Gestionar servidor |
| `/anuncio <titulo> <mensaje> [canal] [mencion] [rol] [imagen] [color]` | Publica un anuncio. Color: `rojo`, `morado`, `#FF8800`… Solo publica donde tú también puedes escribir. | 🔒 Gestionar servidor |
| `/evento crear <nombre> <fecha> […]` | Crea un evento de Discord y lo anuncia con botón "Me interesa". Fecha: `AAAA-MM-DD HH:mm` o `DD/MM/AAAA HH:mm` en la zona del servidor. Opciones: descripción, duración, lugar, canal de voz, canal del anuncio, mención y si se anuncia. | 🔒 Gestionar eventos (o Crear eventos / Gestionar servidor) |
| `/evento lista` | Muestra los próximos eventos del servidor. | Todos |

### Diversión

| Comando | Qué hace | Quién |
| --- | --- | --- |
| `/abrazar` `/besar` `/cachetada` `/acariciar` `/golpear` `/morder` `/saludar` `/chocar` `/picar` `/acurrucar` `<usuario>` | Interacción con GIF y contador. | Todos |
| `/reaccion <tipo>` | GIF de cómo te sientes. | Todos |
| `/cumple guardar <dia> <mes>` · `/cumple borrar` | Guarda o borra tu cumpleaños. | Todos |
| `/cumple ver [usuario]` · `/cumple proximos` | El cumpleaños de alguien o los que vienen. | Todos |
| `/recordar crear <en> <que>` · `/recordar lista` · `/recordar borrar <recordatorio>` | Tus recordatorios. | Todos |
| `/encuesta <pregunta> <opciones> [horas] [varias]` | Encuesta de Discord (opciones separadas con `;`). | Todos |
| `/confesar <texto>` | Confesión anónima en el canal de confesiones. | Todos |
| `/confesion autor <numero>` | Quién escribió una confesión (queda en el registro). | 🔒 Administrador |
| `/nsfw <categoria>` | Imagen +18. Solo en canales +18 autorizados en el panel. | Todos (en esos canales) |

### Niveles y prestigio

| Comando | Qué hace | Quién |
| --- | --- | --- |
| `/level [usuario]` | Tu nivel, XP, puesto y progreso (o los de otra persona). | Todos |
| `/lv [usuario]` | Atajo de `/level`. | Todos |
| `/lb [limite]` | Ranking de niveles del servidor (hasta 25 personas). | Todos |
| `/prestige` | Desde el nivel 100: vuelves al nivel 1 a cambio de más XP para siempre. Pide confirmación. | Todos |
| `/levelrewards` | Qué ganas al subir de nivel. | Todos |
| `/xpinfo` | Cómo funciona el XP y el prestigio. | Todos |

### Economía

Si apagas la economía desde el panel, estos comandos solo avisan que está desactivada.

| Comando | Qué hace | Quién |
| --- | --- | --- |
| `/balance [usuario]` | Cartera y banco tuyos o de otra persona. | Todos |
| `/daily` | Recompensa diaria (500 monedas + 10 por nivel). Cada 24 h; la racha se pierde si pasan más de 48 h. | Todos |
| `/work [trabajo]` | Trabaja para ganar monedas. Una vez por hora. | Todos |
| `/crime` | Arriesgas el 20 % de tu cartera; sale bien la mitad de las veces. Cada 2 h. | Todos |
| `/slut` | "Trabajo nocturno" de alto riesgo y mejor paga. Cada 2 h. | Todos |
| `/rob <usuario>` | Intenta robar de la cartera de alguien; si te atrapan pagas multa. Cada 4 h. | Todos |
| `/give <usuario> <cantidad>` | Regala monedas de tu cartera. | Todos |
| `/deposit <cantidad>` | Guarda monedas en el banco (número o `todo`). | Todos |
| `/withdraw <cantidad>` | Saca monedas del banco (número o `todo`). | Todos |
| `/leaderboard [limite]` | Ranking de quién tiene más monedas (cartera + banco). | Todos |
| `/economy-stats` | Estadísticas de la economía del servidor. | Todos |
| `/tienda` | Lo que se puede comprar (se arma en el panel, en **Tienda**). | Todos |
| `/comprar <articulo> [cantidad]` | Compra un artículo con las monedas de la cartera. Al escribir te sugiere los artículos. | Todos |
| `/inventario [usuario]` | Lo que compraste tú u otra persona. | Todos |
| `/add-money <usuario> <cantidad>` | Da monedas a alguien. | 🔒 Administrador |
| `/remove-money <usuario> <cantidad>` | Quita monedas de la cartera de alguien (número o `todo`). | 🔒 Administrador |
| `/reset-money <usuario>` | Deja en cero la cartera y el banco de alguien. | 🔒 Administrador |
| `/add-money-role <rol> <cantidad>` | Da monedas a todas las personas con un rol. | 🔒 Administrador |

### Juegos (usan las monedas de la cartera)

También se apagan si desactivas la economía.

| Comando | Qué hace | Quién |
| --- | --- | --- |
| `/blackjack <cantidad>` | Blackjack contra el bot (número o `todo`). Gana 1:1; blackjack natural paga 3:2. | Todos |
| `/slots <cantidad>` | Tragamonedas. | Todos |
| `/ruleta <apuesta> <cantidad>` | Ruleta europea: un número del 0 al 36 (paga x36) o `rojo`, `negro`, `par`, `impar` (pagan x2). | Todos |
| `/dado [cantidad]` | Tira un dado: si sale 6 ganas 6 veces lo apostado. Sin cantidad, solo por diversión. | Todos |
| `/ruleta-rusa [camaras]` | Apuestas **toda** tu cartera. De 2 a 12 cámaras (por defecto 6): con más cámaras es más seguro pero ganas menos. | Todos |

### Fichas (solo en el servidor de `FICHAS_SERVIDOR_DISCORD`)

Ahí los comandos de economía y los juegos usan las fichas del servidor de Minecraft. Ver [Fichas](#fichas-la-economía-del-servidor-de-minecraft).

| Comando | Qué hace | Quién |
| --- | --- | --- |
| `/vincular <codigo>` | Une tu cuenta de Discord con tu jugador. El código sale al escribir `/vincular` dentro del juego. | Todos |
| `/desvincular` | Separa tu cuenta de Discord de tu jugador (tus fichas se quedan en el jugador). | Todos |
| `/misiones` | Las 3 misiones de hoy en el servidor y cómo vas. | Todos |
| `/coinflip <rival> <cantidad>` | Volado contra otra persona: los dos ponen lo mismo (de 10 a 500) y el ganador se lleva todo menos 5 de cada 100. | Todos |
| `/loteria ver` · `/loteria comprar [cantidad]` | Lotería semanal: boletos de 25, hasta 10 por persona; el domingo a las 8 PM sale uno y su dueño se lleva 90 de cada 100 fichas juntadas. | Todos |
| `/tienda-juego` · `/comprar-juego <articulo>` | Lo que se compra con fichas y te llega dentro del juego (si no estás conectado, al entrar usa `/entregas`). | Todos |

### Moderación

Además del permiso de Discord, el bot pide que quien lo usa tenga un rol llamado **Moderador**, **Admin** o **Staff**, o algún permiso de moderación.

| Comando | Qué hace | Quién |
| --- | --- | --- |
| `/clear <cantidad>` | Borra de 1 a 100 mensajes del canal (Discord no deja borrar así mensajes de más de 14 días). | 🔒 Gestionar mensajes |
| `/kick <usuario> [razon]` | Expulsa a un miembro. | 🔒 Expulsar miembros |
| `/ban <usuario> [razon]` | Banea a un miembro. | 🔒 Banear miembros |
| `/mute <usuario> <minutos>` | Aísla temporalmente al miembro (no puede escribir, hablar ni reaccionar), hasta 1 semana. Discord lo quita solo al cumplirse el tiempo, aunque el bot se reinicie. | 🔒 Aislar temporalmente a miembros |
| `/unmute <usuario>` | Quita el aislamiento antes de tiempo (o el rol "Muteado" de versiones viejas). | 🔒 Aislar temporalmente a miembros |
| `/lockdown <accion>` | Bloquea (o desbloquea) el canal actual y sus hilos para que solo el staff escriba. | 🔒 Gestionar canales |
| `/warn <usuario> [razon]` | Registra una advertencia. | 🔒 Aislar temporalmente a miembros |
| `/warnings <usuario>` | Historial de advertencias (y cuántas siguen vigentes) y otras acciones de alguien. | 🔒 Aislar temporalmente a miembros |
| `/clearwarns <usuario>` | Quita todas las advertencias vigentes de alguien. | 🔒 Aislar temporalmente a miembros |

### Seguridad y diagnóstico

| Comando | Qué hace | Quién |
| --- | --- | --- |
| `/antiraid status` | Estado y configuración del anti-raid, y si hay un modo raid activo. | 🔒 Gestionar servidor |
| `/antiraid activar` · `/antiraid desactivar` | Prende o apaga la protección (desactivar también termina un modo raid activo). | 🔒 Gestionar servidor |
| `/antiraid configurar […]` | Ajusta cuántas entradas (`entradas`, 3-100) en cuántos segundos (`segundos`, 5-300) cuentan como raid, la `accion`, el `canal` de alertas, la `duracion` del modo raid (1-1440 min) y la `edad_cuenta` mínima (0-365 días). | 🔒 Gestionar servidor |
| `/antiraid levantar` | Termina ahora el modo raid activo. | 🔒 Gestionar servidor |
| `/selftest` | Revisa la base de datos, los comandos registrados y los permisos del bot, y también los autorroles, la tienda y si hay versión nueva. | 🔒 Administrador |
| `/actualizar revisar` | Dice si hay cambios nuevos de BotM en GitHub, sin instalar nada. | 🔒 Dueño del bot |
| `/actualizar ahora` | Baja la versión nueva, instala lo que haga falta y reinicia el bot solo. | 🔒 Dueño del bot |

### Comandos con prefijo

Se escriben como mensaje normal. El prefijo por defecto es `&` y lo puedes cambiar en el panel (**Ajustes**, de 1 a 5 caracteres). Necesitan el **Message Content Intent** activado. Los de economía también se apagan si desactivas la economía.

| Comando | Qué hace |
| --- | --- |
| `&bal [@alguien]` · `&balance` | Saldo (cartera y banco). |
| `&daily` | Recompensa diaria. |
| `&dep <cantidad\|todo>` · `&deposit` | Depositar en el banco. |
| `&with <cantidad\|todo>` · `&withdraw` | Retirar del banco. |
| `&lot` · `&lottery` | Cuántos boletos tienes (todavía no hay sorteos). |
| `&lv [@alguien]` · `&level` · `&rank` | Nivel y puesto. |
| `&lb [cantidad]` · `&leaderboard` | Ranking de niveles (hasta 25). |
| `&help` · `&commands` · `&ayuda` | Lista de comandos rápidos. |

Tus **comandos personalizados** también se usan con el prefijo (por ejemplo `&reglas`).

### Solo en desarrollo

Con `npm run dev` y `DISCORD_DEV_GUILD_ID` puesto se registran además dos comandos de prueba en tus servidores de prueba, solo para administradores: `/stress` (prueba de carga de las colas del bot) y `/oauth-test` (enlaces para probar el login del panel). Sin `DISCORD_DEV_GUILD_ID`, o con `npm start`, el bot no los registra ni los atiende.

---

## Problemas comunes

### npm no funciona en PowerShell (ejecución de scripts deshabilitada)

Si al escribir `npm` aparece algo como *"No se puede cargar el archivo …\npm.ps1 porque la ejecución de scripts está deshabilitada en este sistema"*, ejecuta esto una vez en PowerShell y acepta con `S` (o `Y`):

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

Cierra y vuelve a abrir PowerShell. Otra opción es escribir `npm.cmd` en lugar de `npm`, o usar el **Símbolo del sistema** (cmd).

### El programa se cierra al arrancar

- `❌ Falta SESSION_SECRET en el archivo .env` o `SESSION_SECRET todavía tiene el texto de ejemplo`: genera una clave con el comando del paso 5 y pégala en el `.env`.
- `❌ BotM ya está abierto en otra ventana…`: otra copia de BotM ya usa la base de datos (quizá en otra ventana de PowerShell, minimizada, o otra copia del proyecto que también está en OneDrive). Ciérrala con Ctrl + C. Este aviso solo sale si esa copia **sigue abierta** (después de un apagón o de cerrarla de golpe, BotM se da cuenta solo y arranca normal); si no encuentras la ventana, abre el **Administrador de tareas** (Ctrl + Shift + Esc) → **Detalles** y termina el `node.exe` con el PID que dice el mensaje.
- Otros mensajes de la base de datos de BotM (la carpeta, las tablas): mira [La base de datos de BotM no arranca](#la-base-de-datos-de-botm-no-arranca).
- `❌ DATABASE_DRIVER=pg necesita DATABASE_URL…` (o `neon`): borra `DATABASE_DRIVER` del `.env` para usar la base de datos de BotM, o pon tu `DATABASE_URL`. Si pusiste `DATABASE_URL` y BotM no la ve, revisa que el `.env` esté en la carpeta principal del proyecto y que no se llame `.env.txt` (en el Explorador activa **Vista → Extensiones de nombre de archivo**).
- `❌ El puerto 5000 ya está en uso (EADDRINUSE)`: otro programa ya usa el puerto 5000 (¿dejaste otra ventana con BotM abierta?). Ciérralo, o cambia `PORT`, `APP_URL`, `FRONTEND_URL` y el redirect de Discord al nuevo puerto.
- `❌ No hay permiso para usar el puerto 5000 (EACCES)`: Windows a veces reserva ese puerto para sí mismo (pasa con Hyper-V o WSL). Usa otro, por ejemplo `PORT=3000`, y cambia también `APP_URL`, `FRONTEND_URL` y el redirect de Discord.
- `❌ BotM no pudo arrancar el servidor web`: copia el error completo que sale debajo y pide ayuda. Si usas `npm start`, primero ejecuta `npm run build`.

### La base de datos no conecta

Esto es para cuando usas otra base con `DATABASE_URL`. Al arrancar, BotM prueba la base y escribe `✅ Conectado a la base de datos` o una línea `❌ No se pudo usar la base de datos (…)` que termina con qué hacer. Las más comunes:

- `password authentication failed` (`28P01`): el usuario o la contraseña de `DATABASE_URL` están mal. Si la contraseña tiene símbolos, mira la nota de [contraseñas con símbolos](#opción-c-supabase-railway-docker-u-otro-proveedor).
- `relation "guilds" does not exist` (`42P01`): la base está vacía. Ejecuta `npm run db:push` y reinicia BotM.
- `database "botm" does not exist` (`3D000`): falta crear la base (paso 3, opción B).
- `ECONNREFUSED`: PostgreSQL no está encendido, o el host o el puerto de `DATABASE_URL` están mal. En Windows búscalo en **Servicios** (`postgresql-x64-…`) e inícialo.
- `self-signed certificate`: cambia `sslmode=require` por `sslmode=no-verify` en `DATABASE_URL`.
- `The server does not support SSL connections`: tu PostgreSQL no usa SSL; quita `?sslmode=require` del final de `DATABASE_URL`.

Mientras la base no conecte, el panel abre pero sus secciones muestran errores. Corrige el `.env` y reinicia BotM. **Si no quieres usar otra base**, deja `DATABASE_URL` vacía (`DATABASE_URL=`): BotM usa la suya (empieza sin datos; no copia los de la otra base).

### La base de datos de BotM no arranca

Esto es para la base de datos de BotM (`DATABASE_URL` vacía). Si no puede abrirla, BotM se cierra con una línea `❌` que dice qué pasó:

- `… tiene archivos pero no es una base de datos de BotM`: la carpeta de `DATABASE_DIR` ya tenía otras cosas y BotM no las toca. Elige una carpeta vacía (o una que no exista: BotM la crea).
- `No hay permiso para crear o usar la carpeta de la base de datos`: elige otra carpeta con `DATABASE_DIR`, por ejemplo dentro de Documentos (pero no en OneDrive).
- `Las tablas de la base de datos no coinciden con esta versión de BotM…`: una actualización necesita un cambio que podría borrar datos, y BotM no lo hace solo. Cierra BotM, ejecuta `npm run db:push`, responde sus preguntas con la tabla del [paso 6](#6-instala-las-dependencias-y-crea-las-tablas) y vuelve a arrancar. Si en cambio sale `⚠️ La base de datos tiene cambios pendientes…`, BotM funciona igual: haz lo mismo cuando puedas.
- `No se pudo abrir la base de datos de …`: la carpeta está dañada (por ejemplo, se copió o se restauró con BotM abierto, o hubo un apagón). Con BotM cerrado, pon en su lugar tu último respaldo (paso 3).
- `… es de PostgreSQL 18 y esta versión de BotM usa PostgreSQL 17`: la carpeta es de otra versión de BotM. Vuelve a esa versión, o pide ayuda para pasar los datos.
- `⚠️ Ya hay una base de datos de BotM en …`: no es un error. BotM creó una base nueva porque el proyecto cambió de lugar y la de antes quedó en la otra carpeta. Si quieres tus datos de antes, haz lo que dice el mensaje:
  - Si **sacaste el proyecto de OneDrive**, la de antes está en `%LOCALAPPDATA%\BotM\data`: cierra BotM, pon esa carpeta en `DATABASE_DIR` y vuelve a arrancarlo.
  - Si **el proyecto quedó dentro de OneDrive** (por ejemplo, Windows empezó a hacer copia de seguridad del Escritorio), la de antes está en la carpeta `data` del proyecto, dentro de la nube: **no** pongas esa carpeta en `DATABASE_DIR`. Cierra BotM, borra todo lo que hay dentro de `%LOCALAPPDATA%\BotM\data` (es la base nueva, sin datos), pasa ahí todo lo que hay dentro de la carpeta `data` del proyecto y vuelve a arrancarlo.
- `⚠️ DATABASE_URL tenía el ejemplo de .env.example…`: no es un error. Tu `.env` es de antes y tiene la dirección de ejemplo; BotM la ignora y usa su base de datos. Borra esa línea o déjala vacía (`DATABASE_URL=`).

### El bot aparece desconectado (offline)

El panel abre aunque el bot no se haya conectado. Busca en la consola la línea `❌ El bot de Discord no se pudo conectar.`: dice qué pasó (con el mensaje original de Discord entre comillas) y qué hacer:

- `Falta DISCORD_TOKEN en el archivo .env`: pega el token del bot en `DISCORD_TOKEN` (paso 4).
- `DISCORD_TOKEN no es válido ("An invalid token was provided.")`: el `DISCORD_TOKEN` está mal copiado. Genera otro en **Bot → Reset Token**.
- `Faltan los Privileged Gateway Intents ("Used disallowed intents")`: faltan **Server Members Intent** o **Message Content Intent** (Developer Portal → Bot → Privileged Gateway Intents → Save Changes). BotM necesita los dos: sin el primero no se entera de quién entra (bienvenida y anti-raid) y sin el segundo no lee los comandos con prefijo.
- `No se pudo llegar a Discord` o `Discord rechazó la conexión`: no hay internet, o un firewall, antivirus o proxy bloquea a Discord (o Discord está caído). El bot lo vuelve a intentar solo (cada vez espera un poco más, hasta 5 minutos), así que cuando se arregle se conecta sin reiniciar.
- No hay ningún error: recuerda que el bot vive dentro de `npm run dev`. Si cerraste PowerShell o la computadora se durmió, el bot se apaga.

Si el problema era el token o los intents, el bot no lo reintenta: corrige el `.env` o el Developer Portal y reinicia BotM (Ctrl + C y otra vez `npm run dev`).

### Los comandos `/` no aparecen

- Sin `DISCORD_DEV_GUILD_ID` los comandos se registran **globales** y Discord puede tardar unos minutos (a veces hasta una hora) en mostrarlos. Para verlos al instante pon el ID de tu servidor en `DISCORD_DEV_GUILD_ID` y reinicia `npm run dev`. También ayuda recargar Discord con **Ctrl + R**.
- Revisa la consola: debe decir `✅ … comandos de barra registrados …`. Si dice `❌ No se pudieron registrar los comandos`, casi siempre es que `DISCORD_CLIENT_ID` no es el Application ID de la **misma** aplicación que el token.
- Los comandos con 🔒 no se le muestran a quien no tiene el permiso: es a propósito.
- Si invitaste al bot con otro enlace, vuelve a invitarlo con el del paso 8 (necesita el scope `applications.commands`).

### Veo comandos repetidos o viejos que ya no hacen nada

Discord guarda los comandos de una aplicación en dos listas: la global y una por servidor. Si la aplicación era de otro bot (por ejemplo, reciclaste un bot viejo), sus comandos por servidor siguen ahí y salen junto a los nuevos: repetidos (`/balance`, `/ban`…) o sin respuesta (`/play`, `/radio`…).

BotM los limpia solo: cada vez que arranca y registra sus comandos globales, vacía la lista por servidor de cada servidor donde está, y en la consola sale `🧹 Quitados … comandos viejos del servidor …`. Con `npm run dev` y `DISCORD_DEV_GUILD_ID` puesto, deja solo los de tus servidores de prueba. Después recarga Discord con **Ctrl + R**.

Si `DISCORD_DEV_GUILD_ID` está puesto y además hay comandos globales de antes, en tu servidor de prueba salen repetidos con `npm run dev`. Para quitar las copias de prueba ejecuta una vez `npm run build` y `npm start` con esa variable puesta, o deja `DISCORD_DEV_GUILD_ID` vacío.

Si los comandos repetidos son de **otro bot** que sigue en tu servidor (al escribir `/` sale con otro nombre e ícono), BotM no puede tocarlos: expulsa ese bot del servidor.

### El login dice "El inicio de sesión caducó" (`invalid_state`)

El panel guarda una cookie al pulsar "Iniciar sesión" y la revisa cuando Discord te regresa. Falla si:

- **Abriste el panel con otra dirección distinta a `APP_URL`**. Por ejemplo entraste por `http://127.0.0.1:5000` pero `APP_URL` es `http://localhost:5000`: Discord te regresa a `localhost` y ahí no está la cookie. Entra siempre por la dirección exacta de `APP_URL`.
- Pasaron más de 10 minutos entre pulsar el botón y aceptar en Discord, o empezaste el login en dos pestañas a la vez. Vuelve a intentarlo desde una sola pestaña.
- Tu navegador bloquea las cookies de ese sitio.
- Estás usando `npm start` (producción) sin HTTPS: en producción las cookies solo viajan por HTTPS. Para probar en tu computadora usa `npm run dev`.

### Otros errores del login

- Discord muestra **`Invalid OAuth2 redirect_uri`**: el redirect del Developer Portal no coincide exactamente con `APP_URL` + `/auth/discord/callback` (revisa `http`/`https`, `localhost`/`127.0.0.1` y el puerto).
- El panel dice **"Discord no pudo confirmar tu inicio de sesión"** (`auth_failed`) y la consola muestra `Token exchange failed (401)`: el `DISCORD_CLIENT_SECRET` está mal. Genera otro en **OAuth2 → Reset Secret**.
- Sale **"El inicio de sesión con Discord no está configurado en el servidor"**: faltan `DISCORD_CLIENT_ID` o `DISCORD_CLIENT_SECRET` en el `.env`.
- Entras pero **no ves tu servidor**: solo aparecen los servidores donde eres dueño o tienes **Administrador** o **Gestionar servidor**. Si acabas de recibir el permiso, pulsa **Actualizar**.
- El panel dice **"El bot no está en este servidor"**: invítalo (paso 8).

### La bienvenida, el rol automático, los autorroles o el anti-raid no hacen nada

- Revisa que **Server Members Intent** esté activado (paso 4).
- El rol del bot debe estar **por encima** del rol de bienvenida y de los roles de los autorroles y la tienda (Ajustes del servidor → Roles).
- Si no saluda a alguien que entró, busca en la ventana de BotM una línea que empiece con `[BIENVENIDA]`: dice el motivo. Recuerda que el bot solo ve entrar a la gente mientras esa ventana está abierta.
- Usa `/bienvenida probar`: revisa la configuración y los permisos del bot en el canal.
- Para el anti-raid, revisa que esté **activado** en el panel (**Seguridad**) o con `/antiraid status`.

### `npm run db:push` falla

- `BotM está abierto … cierra BotM (Ctrl + C en su ventana) antes de "npm run db:push"`: con la base de datos de BotM, `db:push` y BotM no pueden usarla a la vez. Cierra BotM y repite.
- Errores de conexión o contraseña (`password authentication failed`, `ENOTFOUND`, `ECONNREFUSED`…): vuelve a copiar la connection string (en Neon, desde **Connect**) y revisa que tu PostgreSQL esté encendido. Son los mismos casos de [La base de datos no conecta](#la-base-de-datos-no-conecta).
- `self-signed certificate in certificate chain` (o `DEPTH_ZERO_SELF_SIGNED_CERT`): cambia `sslmode=require` por `sslmode=no-verify` en `DATABASE_URL`.
- `The server does not support SSL connections`: quita `?sslmode=require` del final de `DATABASE_URL`.
- Las preguntas en inglés no se ven bien o no responden a las flechas: ejecútalo desde PowerShell o el Símbolo del sistema (no desde Git Bash).
- Con una base vieja, si sale un error que dice que la columna `enabled` o `post_interval` de `content_feeds` *contains null values*, abre el **SQL Editor** de Neon (con PostgreSQL en tu computadora, **SQL Shell (psql)** conectado a tu base: en `Database` escribe `botm`), ejecuta esto y vuelve a correr `npm run db:push`:

  ```sql
  UPDATE content_feeds SET enabled = true WHERE enabled IS NULL;
  UPDATE content_feeds SET post_interval = 30 WHERE post_interval IS NULL;
  ```

- Si sale un error de que no se pudo crear `custom_commands_guild_name_unique` porque una clave está *duplicated*, es que tienes dos comandos personalizados con el mismo nombre en un servidor. En el **SQL Editor** de Neon (o en SQL Shell) puedes dejar solo uno de cada nombre con esto y luego repetir `npm run db:push`:

  ```sql
  DELETE FROM custom_commands a
  USING custom_commands b
  WHERE a.guild_id = b.guild_id AND a.name = b.name AND a.id < b.id;
  ```

---

## Claves de Reddit (para que los memes sigan después del 13 de noviembre)

Reddit apaga su RSS público el 13 de noviembre de 2026. Para que los feeds de Reddit sigan publicando, BotM se conecta a la API oficial con una app tuya de Reddit (gratis para un bot personal):

1. Entra a Reddit con tu cuenta y abre <https://www.reddit.com/prefs/apps>.
2. Pulsa **create another app…** (o **create an app**) y llena:
   - **name:** `BotM`
   - Tipo: **script**
   - **redirect uri:** `http://localhost:8080` (Reddit lo pide, pero BotM no lo usa)
3. Pulsa **create app**. El texto raro que sale debajo de "personal use script" es el **client ID**, y el de **secret** es el secreto. Si Reddit te pide llenar una solicitud de acceso a la API antes de dejarte crear la app, llénala (uso personal, un bot de Discord que comparte imágenes de subreddits) y vuelve aquí cuando te la aprueben.
4. Ponlos en el `.env`:
   ```
   REDDIT_CLIENT_ID=el-client-id
   REDDIT_CLIENT_SECRET=el-secreto
   REDDIT_USERNAME=tu-usuario
   ```
5. Cierra BotM y ábrelo otra vez. En la consola (y en `/selftest`) debe salir `✅ Reddit: conectado con la API oficial`.

Con las claves, el bot sabe de verdad qué publicación es NSFW (Reddit lo marca, también en subreddits para adultos) y se salta esas y las marcadas como spoiler. No compartas el secreto con nadie: es como una contraseña de tu app.

## Servidor de Minecraft y avisos de apagón

Todo esto está apagado hasta que pongas sus variables en el `.env` (ver `.env.example`, secciones "Servidor de Minecraft" y "Avisos de apagón").

**Minecraft** (Java 1.7 o más nuevo, sin plugins): con `MINECRAFT_HOST` (la IP de la computadora del servidor en tu casa, p. ej. `192.168.1.60`) el bot le pregunta cada minuto cómo está, igual que la lista de servidores del juego.
- `/minecraft` responde si está encendido, versión, jugadores y quién está conectado.
- Con `MINECRAFT_CANAL_ID` avisa en ese canal cuando el servidor se enciende, se apaga (tras 2 minutos sin contestar) y cuando entra o sale alguien (`MINECRAFT_AVISAR_JUGADORES=0` para quitar esto último).
- Para probar que la PC del bot llega al servidor: `Test-NetConnection 192.168.1.60 -Port 25565` en PowerShell debe decir `TcpTestSucceeded : True`. Si no, abre el puerto 25565 en el Firewall de Windows de la laptop.

**Avisos de apagón:** `scripts/laptop/vigilar-luz.ps1` va en la laptop del servidor. Mira si la laptop se desconecta de la corriente y avisa en Discord "se fue la luz", "volvió la luz" y "batería baja". Puede avisar de dos formas (llena una o las dos al inicio del script):
1. **Webhook de Discord** (recomendado): llega aunque la PC de BotM también se haya apagado con el apagón, siempre que el módem tenga luz o internet.
2. **A BotM** (`POST /hooks/aviso` con `AVISOS_TOKEN`): sale con el bot y puede mencionar un rol (`AVISOS_ROL_ID`), pero solo si la PC de BotM sigue encendida. Para que la laptop llegue, pon `HOST=0.0.0.0` en el `.env` y permite el puerto 5000 en el Firewall de Windows.

### Fichas: la economía del servidor de Minecraft

Con `FICHAS_SERVIDOR_DISCORD`, en ese servidor de Discord el saldo deja de vivir en BotM: es el del servidor de Minecraft (plugin Fichas, que se instala en el servidor). BotM lo lee y lo mueve por RCON con los comandos de consola `fichasbot`. Los demás servidores de Discord siguen con la economía normal.
- Cada quien une su cuenta: dentro del juego escribe `/vincular` y en Discord usa `/vincular <código>`. Sin vincular se puede platicar, pero no ganar ni gastar fichas.
- **Se gana:** 2 fichas por mensaje (uno por minuto, hasta 60 al día; no cuentan los repetidos, los de menos de 5 letras ni los del canal `FICHAS_CANAL_COMANDOS`), 5 por cada 10 minutos en llamada con alguien más (hasta 90 al día), `/daily` (50 el primer día y +10 por cada día seguido, hasta 150; el día cambia a medianoche, hora del centro de México) y `/work` (de 20 a 40, cinco veces al día).
- **Se gasta:** en el casino (máximo 500 por apuesta; 2 de cada 100 fichas apostadas van al pozo, que se lleva quien saque tres 7 en `/slots`), `/coinflip`, `/loteria`, `/give`, la tienda del panel (`/comprar`) y `/comprar-juego`.
- Ahí no existen `/crime`, `/rob`, `/slut`, `/deposit` ni `/withdraw` (las fichas no se pueden robar).
- Si el servidor de Minecraft está apagado, lo ganado espera y se suma solo cuando vuelve; el casino y las tiendas esperan. Si se cobra algo y la respuesta se pierde, BotM lo revisa solo y lo devuelve: nunca cobra ni paga dos veces.
- El domingo a las 8 PM (hora del centro de México) se sortea la lotería y se publica el resumen de la semana del casino en `FICHAS_CANAL_CASINO`.
- **Configuración:** si BotM corre en la misma computadora que el servidor, basta con `MINECRAFT_CARPETA`: BotM lee el puerto y la contraseña de RCON de `server.properties` (necesita `enable-rcon=true`), así la contraseña no se copia a ningún otro lado. Si corre en otra computadora, usa `MINECRAFT_RCON_HOST`, `MINECRAFT_RCON_PUERTO` y `MINECRAFT_RCON_CONTRASENA`, y nunca abras el puerto de RCON a internet.

## Actualizar BotM

**Desde Discord:** usa `/actualizar ahora`. BotM baja los cambios de GitHub, instala las dependencias nuevas si hacen falta y se reinicia solo (el panel web pide iniciar sesión otra vez). Solo lo puede usar el dueño del bot, es decir, quien lo creó en Discord Developer Portal. Con `/actualizar revisar` ves qué hay de nuevo sin instalar nada.

- Al arrancar, y luego cada 6 horas, BotM revisa si hay versión nueva y lo avisa en la consola. Si pones `AUTO_UPDATE=1` en el `.env`, la instala y se reinicia solo.
- No se actualiza solo si cambiaste archivos del proyecto a mano (para no pisarlos) ni si usas `DATABASE_URL` y la versión cambia las tablas: en ese caso te dice que corras `npm run db:push`.
- Al arrancar también sale en la consola una revisión de los autorroles y la tienda (🧪): si un panel perdió su mensaje o el bot ya no puede dar un rol, ahí lo ves.

**A mano:** detén el programa (Ctrl + C) y ejecuta en la carpeta del proyecto:

```powershell
git pull
npm install
npm run dev
```

Antes de actualizar conviene hacer un respaldo de la carpeta de la base de datos (paso 3).

- **Con la base de datos de BotM** no hace falta nada más: al arrancar pone las tablas al día sola. Si algún cambio pudiera borrar datos no lo hace y te lo dice en la consola (mira [La base de datos de BotM no arranca](#la-base-de-datos-de-botm-no-arranca)).
- **Con `DATABASE_URL`**, ejecuta `npm run db:push` **siempre** después de `npm install` y antes de arrancar: si la versión agrega columnas y no lo ejecutas, fallará todo lo que lee la configuración del servidor. Si te hace preguntas, usa la tabla del [paso 6](#6-instala-las-dependencias-y-crea-las-tablas).
- **Si quieres pasar a la base de datos de BotM**, deja `DATABASE_URL` vacía en tu `.env` (`DATABASE_URL=`). Actualizar no cambia tu `.env`: si lo copiaste de un `.env.example` viejo, puede seguir teniendo una dirección. BotM empieza con su base sin datos (no copia los de la base anterior).

---

## Producción (hosting)

Para tenerlo encendido todo el tiempo en un servidor o hosting:

1. Instala las dependencias **completas** con `npm install` (no uses `--omit=dev` ni `--production`: el servidor compilado todavía necesita algunas, como Vite).
2. Pon en el `.env` tu dominio con HTTPS, por ejemplo `APP_URL=https://botm.tudominio.com` y `FRONTEND_URL=https://botm.tudominio.com`, y agrega `https://botm.tudominio.com/auth/discord/callback` en **OAuth2 → Redirects** de Discord. Para la base de datos, lee abajo **La base de datos de BotM necesita un disco permanente**. Si usas `DATABASE_URL`, puede ir la misma base que usabas o la que te dé tu hosting (si el hosting te da una dirección interna para su PostgreSQL, como Railway, úsala ahí).
3. Pon `VITE_DISCORD_CLIENT_ID` en `client/.env` (o como variable de entorno) **antes** de compilar: queda dentro del panel compilado.
4. Compila y arranca:

   ```powershell
   npm run build
   npm start
   ```

   `npm start` pone `NODE_ENV=production` solo y sirve el panel ya compilado desde la carpeta `dist`. Con `DATABASE_URL`, ejecuta antes `npm run db:push`; con la base de datos de BotM no hace falta.

Ten en cuenta:

- **La base de datos de BotM necesita un disco permanente.** Todo queda en su carpeta (`data`, o la de `DATABASE_DIR`). En un VPS o en una computadora tuya no hay que hacer nada. Muchos hostings (Railway, Render, Fly.io…) borran los archivos en cada despliegue o reinicio, salvo que agregues un **volumen** (disco persistente): agrégalo y pon su ruta en `DATABASE_DIR` (por ejemplo `DATABASE_DIR=/data/botm`). Si tu hosting no tiene volúmenes, usa una base aparte con `DATABASE_URL` (paso 3). Para llevarte los datos que ya tienes en tu computadora, cierra BotM y copia la carpeta entera al volumen del hosting.
- **HTTPS es obligatorio.** En producción las cookies de sesión son `secure` y el navegador solo las manda por HTTPS; sin HTTPS no se puede iniciar sesión. Si usas un proxy delante (Nginx, Caddy, o el de tu hosting) que se encarga del HTTPS, ya está soportado (`trust proxy`).
- **Las sesiones viven en memoria.** Cada vez que reinicias el programa, todos tienen que volver a iniciar sesión en el panel. También caducan tras 24 horas sin usar el panel. El bot no se ve afectado.
- **Una sola copia a la vez.** No corras BotM dos veces con el mismo token (ni en dos computadoras, ni con varias instancias en el hosting): el bot respondería doble y publicaría doble, y parte de su estado (esperas, modo raid, sesiones del panel) vive en la memoria de cada copia. (Con la base de datos de BotM, una segunda copia en la misma carpeta ni siquiera arranca.) Si te mudas de hosting, apaga la copia vieja cuando la nueva esté conectada.
- `DEV_BYPASS_AUTH` no funciona en producción aunque lo pongas, y `/stress` y `/oauth-test` no se registran.

---

## Bueno saber

- **Rol "Muteado" viejo:** si usabas la versión anterior, al conectarse el bot pasa a quienes aún tenían ese rol al aislamiento de Discord por el tiempo que les quedaba. El rol se queda en el servidor; puedes borrarlo a mano.
- **Mientras el modo raid está activo** el bot no da la bienvenida ni el rol automático a quien entra. Si alguien legítimo entró en ese rato, dale el rol a mano.
- **Lotería:** los boletos se acumulan, pero todavía no hay sorteos.
- **Twitter/X:** no está disponible; hay feeds de noticias y de Reddit.
- **Reddit:** Reddit anunció que **apaga su RSS el 13 de noviembre de 2026**; desde ese día los feeds de Reddit solo publican si pusiste [claves de Reddit](#claves-de-reddit-para-que-los-memes-sigan-después-del-13-de-noviembre) (la consola y `/selftest` avisan si faltan). Sin claves, mientras dure el RSS:
  - Como el RSS no dice qué es NSFW, el bot solo publica imágenes subidas a Reddit (`i.redd.it`) a las que Reddit les pone miniatura (a quien lee sin cuenta no se la pone en las NSFW) y que no dicen NSFW en el título. Si un subreddit no muestra miniaturas a nadie sin cuenta, el bot no publica de ahí y lo dice en la consola.
  - Ese filtro solo sirve en subreddits normales: dentro de un subreddit para adultos Reddit no marca nada. El panel rechaza los nombres que claramente lo son (nsfw, porn, gonewild…), pero no puede reconocerlos todos: no pongas subreddits para adultos.
  - Reddit deja leer su RSS más o menos una vez por minuto, contando todos los subreddits (y los feeds de noticias que apunten a reddit.com). El bot va al ritmo que marca Reddit, reutiliza cada lista 10 minutos y, si Reddit pide esperar, espera: el feed lo vuelve a intentar al minuto siguiente sin perder su turno, y pasa primero el que lleva más tiempo esperando. Con varios feeds de Reddit a la misma hora, salen uno por minuto; si alguno lleva más de 15 minutos esperando, sale un aviso en la consola.
- **Noticias de sitios en tu red local:** por seguridad, el bot solo lee feeds de sitios públicos de internet (nunca de `localhost` ni de direcciones como `192.168.x.x`).
- **Preguntas del día:** están en `server/bot/data/preguntasDelDia.ts`. Puedes agregar o quitar las que quieras; el bot recuerda cuáles ya salieron (si corriges el texto de una, cuenta como nueva).

---

## Dónde está cada cosa

```text
botM/
├── client/                  Panel web (React)
│   ├── .env                 VITE_DISCORD_CLIENT_ID (lo creas tú)
│   └── src/pages/           Una página por sección del panel
├── server/
│   ├── index.ts             Arranca todo: servidor web, panel y bot
│   ├── db.ts                Conexión a la base de datos (la de BotM, Neon o cualquier PostgreSQL)
│   ├── embeddedDb.ts        Base de datos de BotM (PGlite): abrirla, cerrarla y consultas seguras
│   ├── dataFolder.ts        Carpeta de esa base y su candado (una sola copia de BotM a la vez)
│   ├── schemaSync.ts        Crea y pone al día sus tablas al arrancar
│   ├── routes.ts, routes/   API del panel (login, ajustes, estadísticas…)
│   ├── services/reddit.ts   Lee el RSS de Reddit (espaciado, con pausa si Reddit pide esperar)
│   ├── services/rss.ts      Lee feeds de noticias (RSS/Atom, Google Noticias, YouTube)
│   ├── services/safeFetch.ts Descarga páginas públicas con límites (nunca la red local)
│   └── bot/
│       ├── commands/        Comandos de barra y con prefijo
│       ├── events/          XP, monedas y bienvenidas
│       ├── middleware/      Anti-raid
│       ├── data/            Preguntas del día
│       └── scheduler.ts     Pregunta del día y feeds de noticias y Reddit (revisa cada minuto)
├── shared/
│   ├── schema.ts            Tablas de la base de datos
│   └── api.ts               Tipos que comparten el panel y el servidor
├── scripts/                 Modo desarrollo o producción de npm run dev y npm start
├── data/                    Base de datos de BotM, si no está en otro lado (se crea sola; ver paso 3)
├── .env                     Tus llaves (lo creas tú; nunca lo compartas)
└── .env.example             Plantilla del .env
```

Comandos de npm disponibles:

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Arranca el bot y el panel en modo desarrollo (el panel se actualiza solo al cambiar el código). |
| `npm run db:push` | Crea o actualiza las tablas de la base de datos. Con la base de datos de BotM casi nunca hace falta (BotM lo hace solo al arrancar) y solo funciona con BotM cerrado. |
| `npm run build` | Compila el panel y el servidor en la carpeta `dist`. |
| `npm start` | Arranca la versión compilada en modo producción. |
| `npm run check` | Revisa los tipos de TypeScript (para desarrolladores). |
