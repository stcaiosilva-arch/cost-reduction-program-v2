import { ActionIcon, Button, createTheme, MantineProvider, MultiSelect, Select, Tooltip } from '@mantine/core'
import type { ReactNode } from 'react'
// Only component styles are loaded. Mantine's body reset and :root variables would affect other pages.
import '@mantine/core/styles/global.css'
import '@mantine/core/styles/UnstyledButton.css'
import '@mantine/core/styles/VisuallyHidden.css'
import '@mantine/core/styles/Paper.css'
import '@mantine/core/styles/Popover.css'
import '@mantine/core/styles/CloseButton.css'
import '@mantine/core/styles/Group.css'
import '@mantine/core/styles/Loader.css'
import '@mantine/core/styles/ScrollArea.css'
import '@mantine/core/styles/Input.css'
import '@mantine/core/styles/InlineInput.css'
import '@mantine/core/styles/Checkbox.css'
import '@mantine/core/styles/Pill.css'
import '@mantine/core/styles/PillsInput.css'
import '@mantine/core/styles/Combobox.css'
import '@mantine/core/styles/ActionIcon.css'
import '@mantine/core/styles/Button.css'
import '@mantine/core/styles/Text.css'
import '@mantine/core/styles/Tooltip.css'
import '@mantine/core/styles/Alert.css'
import '@mantine/core/styles/Tabs.css'

const theme = createTheme({
  primaryColor: 'dashboard',
  primaryShade: 6,
  colors: { dashboard: ['#eef8ff', '#d9edfc', '#b2d9f3', '#83c2e7', '#59addd', '#3597ce', '#0879be', '#0868a8', '#07578d', '#064674'] },
  fontFamily: 'Inter, system-ui, sans-serif',
  defaultRadius: 'md',
  cursorType: 'pointer',
  respectReducedMotion: true,
  components: {
    Button: Button.extend({ defaultProps: { size: 'xs', variant: 'light' } }),
    ActionIcon: ActionIcon.extend({ defaultProps: { size: 32, variant: 'subtle' } }),
    MultiSelect: MultiSelect.extend({ defaultProps: { size: 'xs', radius: 'md', comboboxProps: { withinPortal: false, zIndex: 60, transitionProps: { duration: 100 } } } }),
    Select: Select.extend({ defaultProps: { size: 'xs', radius: 'md', comboboxProps: { withinPortal: false, zIndex: 60, transitionProps: { duration: 100 } } } }),
    Tooltip: Tooltip.extend({ defaultProps: { withinPortal: false, withArrow: true, openDelay: 300, zIndex: 70 } }),
  },
})
const getRootElement = () => document.querySelector<HTMLElement>('.immersive-dashboard') ?? undefined

export function DashboardTheme({ children }: { children: ReactNode }) {
  return <MantineProvider theme={theme} forceColorScheme="light" cssVariablesSelector=".immersive-dashboard" getRootElement={getRootElement} deduplicateCssVariables={false} env={import.meta.env.MODE === 'test' ? 'test' : undefined}>
    {children}
  </MantineProvider>
}
