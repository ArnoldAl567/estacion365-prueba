# Panel administrativo

El panel se organiza por funcionalidades, siguiendo la [guía de organización de Angular](https://angular.dev/style-guide#organize-your-project-by-feature-areas).
Cada área reúne sus componentes, plantillas, estilos y pruebas. Los enlaces y las
reglas de acceso mantienen su comportamiento anterior.

## Dónde encontrar cada funcionalidad

| Carpeta | Responsabilidad |
| --- | --- |
| `shell/` | Composición de pantallas, estructura del panel y menú de navegación. |
| `navigation/` | Definición de páginas, enlaces, compatibilidad con URLs anteriores y permisos por función. |
| `session/` | Inicio, cierre y restauración de sesión; pantalla de acceso. |
| `salon/` | Mesas, zonas y acceso a la toma de pedidos por mesa. |
| `kitchen/` | Pantalla de Cocina, filtros, indicadores, comandas y reglas de alertas por tiempo. |
| `orders/` | Actualización de pedidos, acciones y modales para crear, consultar o cancelar. |
| `history/` | Historial de pedidos cerrados, filtros, fechas y paginación. |
| `cash/` | Turnos, cobros, cierre de mesas e historial de pagos. |
| `inventory/` | Insumos, categorías, unidades, proveedores, compras, movimientos, recetas y consumo. |
| `inventory/incidents/` | Desvíos y mermas. |
| `settings/general/` | Configuración operativa del restaurante. |
| `settings/team/` | Usuarios, permisos mostrados y edición de accesos. |
| `settings/sound/` | Preferencia de sonido y reproducción de avisos. |
| `menu/` | Categorías y modificadores del menú. |
| `reports/` | Reportes operativos y de ventas. |
| `dashboard/` | Pantalla inicial e indicadores del negocio. |
| `shared/` | Avisos temporales y presentación de errores del panel. |

## Responsabilidades y ciclo de vida

`OperationsPanel` compone las pantallas y coordina transiciones de sesión y de
página. No consulta historiales, administra usuarios, reproduce audio ni mantiene
temporizadores de pedidos.

Los servicios del panel se declaran en sus `providers`, para que cada instancia
tenga su propio estado y lo libere al salir:

- `OperationsSession`: autenticación y estado de acceso.
- `OperationsPermissions`: reglas de acceso usadas por el menú y los enlaces directos.
- `OperationsNavigationState`: página actual y sincronización con el historial del navegador.
- `OperationsFeed`: pedidos, conexión, reloj y actualización periódica. Conserva los
  intervalos de 3 segundos para pedidos y 1 segundo para los cronómetros; no inicia
  temporizadores duplicados y los elimina junto con sus eventos al destruirse.
- `OperationsOrderActions`: estados de edición, detalle y cancelación, y sus operaciones.
- `OperationsHistoryState`: conserva los filtros al cambiar de pantalla. Sus resultados
  se limpian al cerrar sesión y descarta respuestas de búsquedas anteriores.
- `OperationsSound`: guarda la preferencia por usuario y administra el audio y los
  permisos del navegador. Cerrar sesión silencia el audio sin borrar la preferencia.
- `OperationsNotices`: mensajes temporales con limpieza automática.

La actualización de pedidos descarta respuestas pendientes de una sesión anterior,
incluso si vuelve a entrar el mismo usuario. Las acciones y los detalles también
evitan aplicar resultados después de cerrar o destruir su contexto.

El historial, el equipo, las opciones de sonido y la pantalla de Cocina tienen sus
propios componentes. Los modales de pedidos están en `orders/dialogs/`; la
confirmación en dos pasos de una cancelación está en `orders/cancellation/`.

## Código compartido con la carta pública

La API `LocalOperationsApi`, los modelos de pedidos y los servicios de catálogo
siguen en `app/services/` y `app/models/` porque también los utiliza la carta pública.
Los controles reutilizables —modales, paginación y confirmaciones— permanecen en
`app/components/`. Evita duplicarlos dentro de cada área.

Los valores y controles visuales comunes siguen en
[`src/styles/operations`](../../../styles/operations/README.md). La distribución
particular de cada pantalla pertenece a su componente.

## Comprobación de cambios

Desde la raíz del repositorio:

```powershell
npm run build
npm test -- --watch=false --browsers=ChromeHeadless
```

Las pruebas están junto a la funcionalidad que comprueban. Las de `shell/` verifican
recorridos entre módulos, el acceso por función, el sonido y los diálogos. Las de
`orders/` comprueban también la limpieza de temporizadores y las respuestas que
llegan después de cerrar sesión. Las de estilos conservan comprobaciones a 390 y
1366 píxeles de ancho.
