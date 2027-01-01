# Club Social y Deportivo Presidente Derqui — propuesta de sitio con backend real

Prototipo del sitio del club, pero ya no es solo HTML suelto: tiene un servidor
(Node + Express) y una base de datos real (SQLite) que guarda socios,
noticias, fixtures, eventos, inscripciones a actividades y pagos.

Corre 100% en tu computadora, no necesita internet para funcionar (salvo para
instalar las dependencias la primera vez).

## Cómo correrlo en tu computadora

1. Instalá [Node.js](https://nodejs.org/) (versión 18 o más nueva) si no lo tenés.
2. Abrí una terminal en esta carpeta y corré:

```bash
npm install
npm run seed
npm start
```

3. Abrí http://localhost:3000 en el navegador.

`npm run seed` crea la base de datos (`data/club.db`) con usuarios y
contenido de ejemplo. Solo hace falta correrlo una vez (si ya tiene datos, no
hace nada). Si en algún momento querés empezar de cero, borrá el archivo
`data/club.db` y volvé a correr `npm run seed`.

## Verificar que todo funciona (`npm test`)

El proyecto tiene una batería de pruebas automáticas que arranca el servidor
contra una base de datos descartable (nunca toca `data/club.db`) y prueba de
punta a punta el registro, el login, los permisos por rol, el import de
socios por CSV, el pago simulado, etc. Sirve para confirmar que un cambio no
rompió nada, sin tener que probar todo a mano:

```bash
npm test
```

## Usuarios de prueba

| Rol | Email | Contraseña | Para qué sirve |
|---|---|---|---|
| Superadmin | admin@clubderqui.org.ar | admin1234 | Tu cuenta: carga noticias, fixtures, horarios y socios existentes. |
| Prensa / Community Manager | prensa@clubderqui.org.ar | prensa1234 | Solo puede publicar noticias (para el/la CM de Instagram). |
| Socio | socio1@ejemplo.com | socio1234 | Cuota activa, ya inscripto a Fútbol 11. |
| Socio | socio2@ejemplo.com | socio1234 | Cuota pendiente, sin actividades. |
| Socio | socio3@ejemplo.com | socio1234 | Cuota activa, inscripto a dos actividades. |

Desde "Quiero inscribirme" en la página también se puede crear un socio nuevo,
como haría cualquier persona real.

## Qué es real y qué sigue siendo una simulación

**Ya es real:**
- Los usuarios, las contraseñas (encriptadas), los roles y las sesiones.
- Las noticias, los fixtures, los eventos y las inscripciones a actividades:
  se guardan en la base de datos y sobreviven si cerrás y volvés a abrir el
  servidor.
- Los permisos por rol: un socio no puede publicar noticias, prensa no puede
  cargar fixtures ni ver la lista de socios, y todo eso se controla en el
  servidor (no es solo esconder un botón en la pantalla).
- Cada socio puede cambiar su propia contraseña desde su perfil (importante
  para quien se dio de alta con la contraseña temporal del import por CSV).
- Un freno básico a fuerza bruta: después de muchos intentos de login
  fallidos seguidos para el mismo email, el servidor bloquea ese email por
  unos minutos, se use la contraseña correcta o no.
- El pago de cuota con Mercado Pago, la emisión de factura electrónica AFIP y
  el envío del comprobante por email: todo está conectado de verdad al código
  real de Mercado Pago/AFIP/email — ver las secciones de abajo para activar
  cada una con las credenciales reales del club. Mientras no estén esas
  credenciales, cada pieza cae sola a un modo de prueba (pago simulado, recibo
  sin validez fiscal, email guardado en una carpeta local) para que la demo
  siga funcionando de punta a punta sin romperse.

**Todavía pendiente, a propósito:**
- El sitio corre solo en esta computadora (`localhost`). Para que lo vea
  gente desde afuera hace falta subirlo a un hosting (ese es un paso
  posterior, cuando ya esté decidido qué va a tener el sitio final).

## Activar Mercado Pago real (Checkout Pro)

El pago de cuota ya tiene la integración real hecha (crea una preferencia de
pago, redirige al checkout de Mercado Pago y confirma el pago consultando a
Mercado Pago directamente, nunca confiando en lo que diga el navegador). Para
activarla hace falta:

1. Que el club tenga una cuenta de Mercado Pago (la de tesorería, o la que
   use para cobrar). Desde esa cuenta, en
   [Tus integraciones](https://www.mercadopago.com.ar/developers/panel) se
   obtiene el **Access Token** (usar primero el de prueba, que empieza con
   `TEST-`, antes que el de producción).
2. Definir ese token como variable de entorno al arrancar el servidor:
   ```
   MP_ACCESS_TOKEN=TEST-xxxxxxxx npm start
   ```
3. Opcional: definir el monto real de la cuota (si no se definen, se usan
   valores de ejemplo marcados como "a confirmar por tesorería" en la
   pantalla de pago, porque el sitio actual del club no publica ningún
   arancel):
   ```
   MP_PRECIO_INDIVIDUAL=5000 MP_PRECIO_FAMILIAR=9000 MP_ACCESS_TOKEN=TEST-xxxxxxxx npm start
   ```
4. Si el sitio ya tiene un dominio público (no solo `localhost`), definir
   también `PUBLIC_BASE_URL=https://clubderqui.org.ar` para que Mercado Pago
   sepa a dónde devolver al socio y a dónde avisar que el pago se acreditó.

Sin `MP_ACCESS_TOKEN` configurado, el botón de pago sigue funcionando en modo
simulado (como antes), y la pantalla lo aclara.

## Facturación electrónica (AFIP) y envío de comprobante por email

Cuando un pago se aprueba (Mercado Pago real o el pago simulado), el sistema
intenta emitir una **factura AFIP real** con CAE y código QR, genera un PDF y
se lo manda por email al socio. Esto está conectado de verdad (`src/services/afip.js`,
`src/services/receipt.js`, `src/services/mailer.js`), pero cada parte necesita
sus propias credenciales reales del club para funcionar en serio:

### AFIP (factura con CAE)

Emitir una **factura** válida (no solo un comprobante interno) requiere que
el club esté inscripto en AFIP para facturación electrónica, con su CUIT y un
certificado digital (`.crt` + `.key`) dado de alta para el servicio de
Facturación Electrónica (wsfev1) en la web de AFIP — es un trámite del
club/contador, no algo que se resuelva solo con código. Con ese certificado
ya emitido, se activa con estas variables de entorno:

```
AFIP_CUIT=20123456789
AFIP_CERT_PATH=/ruta/al/certificado.crt
AFIP_KEY_PATH=/ruta/a/la/clave_privada.key
AFIP_PUNTO_VENTA=1            # el punto de venta habilitado en AFIP para este servicio
AFIP_TIPO_COMPROBANTE=11      # 11 = Factura C (lo habitual para un club exento); 6 = Factura B; 1 = Factura A
AFIP_PRODUCTION=false         # true recién cuando el club ya probó en homologación y está listo para facturar en serio
```

Sin estas variables, el sistema no inventa una factura: genera en su lugar un
**recibo de pago sin validez fiscal**, aclarado como tal en el propio PDF, para
que el socio igual se quede con un comprobante de lo que pagó.

Cada comprobante (factura o recibo) se guarda además en `data/comprobantes/`,
no solo se manda por email: el socio puede volver a verlo cuando quiera desde
su perfil ("Mis comprobantes de pago"), y el superadmin desde el panel de
Pagos. El PDF solo lo puede abrir el dueño del pago o un superadmin.

### Email (envío del comprobante)

```
SMTP_HOST=smtp.ejemplo.com
SMTP_PORT=587
SMTP_USER=tesoreria@clubderqui.org.ar
SMTP_PASS=la-contraseña-o-token-de-esa-cuenta
SMTP_FROM=tesoreria@clubderqui.org.ar   # opcional, si no se define usa SMTP_USER
SMTP_SECURE=false                       # true si el proveedor pide conexión SSL directa (suele ser el puerto 465)
```

Sin estas variables, el email no se pierde ni se inventa que se mandó: queda
guardado como archivo en `data/outbox/` (con el PDF adjunto), para poder
revisar el contenido exacto que se le mandaría al socio una vez que el club
tenga una cuenta de correo real para esto.

El panel de Administración, pestaña "Pagos", siempre muestra si cada pago
generó factura (con su CAE) o recibo, y si el email se mandó de verdad o
quedó pendiente de una cuenta real.

## Variables para correr esto en un hosting real (no solo local)

```
NODE_ENV=production          # activa la cookie de sesión "secure" (requiere HTTPS) y exige SESSION_SECRET
SESSION_SECRET=algo-largo-y-aleatorio-elegido-una-sola-vez
TRUST_PROXY=true             # solo si queda detrás de un proxy (nginx, Cloudflare, etc.)
PUBLIC_BASE_URL=https://clubderqui.org.ar   # para que los links de Mercado Pago y de recuperar contraseña apunten bien
```

Local, en tu computadora, ninguna de estas hace falta: el servidor arranca
igual, sin `NODE_ENV=production`, por http y con un secreto de sesión por
defecto (obviamente no apto para producción real).

## Subirlo a un servidor real (AWS EC2 paso a paso)

Esto asume que ya tenés cuenta de AWS y, si vas a usar el dominio real, acceso
a la gestión de DNS de `clubderqui.org.ar` (ver más abajo qué pedir).
Recomendado: probar primero en un subdominio (`nuevo.clubderqui.org.ar`) antes
de reemplazar el sitio oficial.

1. **Crear una instancia nueva, dedicada a este sitio** (no reutilices una que
   ya tenga otra cosa corriendo): EC2 → Launch instance →
   - **Nombre**: `clubderqui-web` o similar.
   - **AMI**: Ubuntu Server 24.04 LTS (la opción marcada "Free tier eligible").
   - **Tipo de instancia**: `t3.micro` alcanza de sobra para un club (y entra
     en la capa gratuita si tu cuenta todavía la tiene).
   - **Key pair**: creá una nueva (o usá una que ya tengas) y guardá el
     archivo `.pem` — es tu única forma de entrar por SSH, no hay
     contraseña.
   - **Network settings → Firewall (security groups)**: marcá "Allow SSH
     traffic" (desde tu IP, no "Anywhere" si podés evitarlo), "Allow HTTP
     traffic" y "Allow HTTPS traffic". Esto abre los puertos 22, 80 y 443.
   - Lanzar la instancia y anotar su **IP pública**.
2. **Asignarle una IP elástica** (para que no cambie si la reiniciás): EC2 →
   Elastic IPs → Allocate → Associate a la instancia que acabás de crear. Sin
   esto, cada reinicio de la instancia le cambia la IP pública y hay que
   volver a apuntar el DNS.
3. **Conectarte por SSH** desde tu computadora:
   ```
   ssh -i "ruta/a/tu-clave.pem" ubuntu@<IP-elástica>
   ```
   (en Windows, con la clave `.pem` abierta en PowerShell o con PuTTY si
   preferís esa vía).
4. **Instalar Node.js y git**:
   ```
   sudo apt update && sudo apt install -y nodejs npm git nginx
   ```
   (si `apt` trae una versión de Node muy vieja, usar
   [nodesource](https://github.com/nodesource/distributions) para instalar
   Node 20 o 22).
5. **Clonar el proyecto y configurarlo**:
   ```
   git clone https://github.com/florssantoro/clubderqui.git
   cd clubderqui
   npm install
   cp deploy/.env.example .env
   nano .env        # completar SESSION_SECRET y lo demás que corresponda
   npm run seed     # solo la primera vez, para crear la base con los usuarios iniciales
   ```
6. **Dejarlo corriendo siempre** (con `systemd`, para que arranque solo si el
   servidor se reinicia):
   ```
   sudo cp deploy/clubderqui.service /etc/systemd/system/
   sudo nano /etc/systemd/system/clubderqui.service   # ajustar User= y las rutas
   sudo systemctl daemon-reload
   sudo systemctl enable --now clubderqui
   sudo systemctl status clubderqui   # tiene que decir "active (running)"
   ```
7. **Poner nginx delante** (para que el sitio se vea en el puerto 80/443 en
   vez del 3000, y para poder agregar HTTPS):
   ```
   sudo cp deploy/nginx-clubderqui.conf /etc/nginx/sites-available/clubderqui
   sudo ln -s /etc/nginx/sites-available/clubderqui /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   ```
8. **Activar HTTPS** (gratis, con Let's Encrypt):
   ```
   sudo apt install -y certbot python3-certbot-nginx
   sudo certbot --nginx -d clubderqui.org.ar -d www.clubderqui.org.ar
   ```
9. **Apuntar el dominio acá**: en la gestión de DNS, crear un registro A que
   apunte `clubderqui.org.ar` (o el subdominio de prueba) a la IP elástica de
   la instancia.

Para actualizar el sitio más adelante (cada vez que yo te traiga cambios
nuevos): `cd clubderqui && git pull && npm install && sudo systemctl restart
clubderqui`.

### Que la base de datos quede segura ahí (no en tu compu)

Una vez desplegado, el archivo de la base (`data/club.db`) vive en el disco de
la instancia EC2, no en tu computadora — eso ya resuelve lo de "no correr
localmente". Para que además esté respaldada, lo más simple con EC2 es dejar
programado un snapshot automático del volumen (EC2 → Elastic Block Store →
Lifecycle Manager → crear una política que saque una foto diaria del disco de
la instancia). Así, si algo se rompe, se puede restaurar el disco entero tal
como estaba el día anterior.

### Qué pedir, concretamente, para poder hacer todo esto

- Acceso a la cuenta de AWS (si todavía no lo tenés vos directamente).
- Acceso a donde se gestiona el DNS de `clubderqui.org.ar` — puede estar en
  el hosting actual, en NIC Argentina (el registrador de dominios `.org.ar`)
  o en otro proveedor. Si no sabés dónde es, preguntá puntualmente "¿dónde
  están los registros DNS del dominio y quién tiene esa cuenta?": sin esto no
  se puede apuntar el dominio a ningún lado nuevo.
- Si vas a dar de baja el hosting actual (el que tiene el WordPress), acceso
  a ese panel también, para poder hacer el apagado ordenado.

## Roles y qué puede hacer cada uno

- **Socio**: ve su perfil, se inscribe a actividades, paga la cuota (real con
  Mercado Pago si está configurado, simulado si no) y recibe su comprobante
  por email.
- **Prensa / Community Manager**: además de lo anterior si también es socio,
  puede publicar y borrar noticias desde el panel de Administración. Pensado
  para que la persona que maneja Instagram pueda subir la misma noticia acá.
- **Superadmin** (vos): todo lo anterior, más cargar fixtures, horarios y
  eventos, dar de alta a los socios que ya existen hoy en papel/planilla
  (se les genera una contraseña temporal para pasarles), cambiar el estado de
  cuota de cualquier socio a mano, y ver el registro de pagos.

## Por qué SQLite y no MongoDB

Se usó una base de datos SQL (SQLite) en vez de MongoDB porque los datos del
club son relacionales por naturaleza: un socio tiene pagos, inscripciones a
actividades y (si es prensa) noticias publicadas, todos relacionados por su
id, con reglas claras (un email no se puede repetir, un pago siempre
pertenece a un socio que existe). Eso es exactamente lo que SQL resuelve
mejor que una base de documentos como MongoDB, que brilla más con datos
sueltos y de forma variable. SQLite además no necesita instalar ni correr un
servidor de base de datos aparte: es un único archivo (`data/club.db`), lo
que lo hace ideal para correr en tu computadora sin configuración. El día de
mañana, si el sitio se sube a un hosting real, migrar de SQLite a Postgres
(otra base SQL, pensada para producción) es un cambio chico porque el
lenguaje de consultas es el mismo.

## Estructura del proyecto

```
src/
  db.js          crea las tablas la primera vez
  seed.js         carga usuarios y contenido de ejemplo
  server.js       servidor Express
  middleware/auth.js   sesión, login requerido, permisos por rol
  routes/         un archivo por grupo de endpoints (auth, news, fixtures, events, activities, members, payments)
public/
  index.html      toda la interfaz (una sola página, con rutas por #hash)
  app.js          llama a la API y arma la pantalla
  styles.css
  images/         fotos reales del club
data/
  club.db         la base de datos (se crea sola, no se sube al repositorio)
```
