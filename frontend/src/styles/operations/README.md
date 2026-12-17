# Estilos del panel administrativo

La carta pública conserva su tema en `src/styles.scss` y en sus componentes. Las
variables del panel se declaran únicamente en `app-operations-panel`, por lo que
no cambian la carta pública aunque ambas vistas se hayan cargado en la misma sesión.

## Responsabilidades

| Archivo | Responsabilidad |
| --- | --- |
| `_tokens.scss` | Colores semánticos, escala de texto, pesos, espacios, radios y tamaños mínimos de controles. |
| `_dark-theme.scss` | Paleta oscura del panel. Las variables `--ui-dark-*` permiten conservar el color claro de cada componente como respaldo. |
| `_primitives.scss` | Botones y sus variantes, campos y validación, tarjetas de trabajo, tablas, avisos y formularios proyectados en modales. |
| `_typography.scss` | Asignación de la escala de texto a títulos, etiquetas, tablas, botones y modales. |
| `operations-theme.ts` | Carga las hojas compartidas una sola vez al entrar al panel. |
| SCSS de cada componente | Distribución propia, gráficos, estados particulares y adaptación a pantallas pequeñas. |

`OperationsTheme` carga los estilos compartidos y la paleta oscura. Cambia los
colores de un componente mediante los roles de la paleta y conserva sus colores
claros como respaldo en los componentes que usa la carta pública.

Los estilos de mesas y comandas están en sus componentes. La navegación está en
`app/features/operations/shell/`; el equipo en `settings/team/` y el historial en
`history/`, dentro de la misma carpeta de funcionalidades.
Los estilos administrativos del catálogo están limitados a `.admin-page.embedded`.

## Al añadir o modificar una pantalla

- Cambia un valor compartido en `_tokens.scss`, no en varias pantallas.
- Utiliza `var(--ui-text-body)`, `var(--ui-text-control)`, `var(--ui-space-4)`,
  `var(--ui-accent)`, `var(--ui-line)` y los demás roles disponibles.
- Reutiliza las clases `workflow-*`, `ops-primary` y `ops-secondary` para formularios,
  tarjetas, tablas y acciones comunes. Los estados de peligro tienen su variante
  explícita; no necesitan sobrescribir el color del botón desde otro módulo.
- Mantén la distribución propia en el SCSS del componente, con la encapsulación
  habitual de Angular. Los colores particulares de una mesa o una alerta de cocina
  pertenecen a ese componente.
- En componentes reutilizables fuera del panel utiliza un valor de respaldo, por
  ejemplo `var(--ui-control-height, 44px)`.
- Conserva el foco visible, los controles de al menos 44 px y la adaptación móvil.
  Respeta `prefers-reduced-motion` para las animaciones.
- No añadas selectores globales sin el ámbito `app-operations-panel`, ni `!important`
  para resolver diferencias de apariencia. La excepción existente es la preferencia
  de movimiento reducido.

## Comprobación

Desde la raíz del repositorio:

```powershell
npm run build
npm test -- --watch=false --browsers=ChromeHeadless
```

`app/features/operations/shell/operations-theme.spec.ts` comprueba en el navegador los estilos calculados de
componentes reales: coherencia entre botones y formularios de varios módulos,
colores de alertas de cocina y aislamiento del tema público.
