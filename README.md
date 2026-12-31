# Club Presidente Derqui — propuesta de sitio con backend real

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

**Todavía es una simulación, a propósito:**
- El pago de la cuota: queda registrado en la base (tabla de pagos) y marca
  la cuota como activa, pero no pasa por ningún medio de pago real todavía.
  Conectarlo a Mercado Pago (Checkout Pro) es un paso aparte que necesita que
  tesorería dé de alta una cuenta del club.
- El sitio corre solo en esta computadora (`localhost`). Para que lo vea
  gente desde afuera hace falta subirlo a un hosting (ese es un paso
  posterior, cuando ya esté decidido qué va a tener el sitio final).

## Roles y qué puede hacer cada uno

- **Socio**: ve su perfil, se inscribe a actividades, paga la cuota (simulado).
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
