import { createTheme, ThemeProvider } from '@mui/material/styles'
import { DataGrid, type GridColDef, type GridRowParams } from '@mui/x-data-grid'
import type { Idea } from '../../../../types/domain'
import { formatBRL } from '../../../../lib/utils/formatters'

type Metric = 'expectedSaving' | 'actualSaving' | 'forecastSaving'
type Props = { ideas: Idea[]; metric: Metric; metricLabel: string; squadName: (id: string) => string; openIdea: (idea: Idea) => void }
const theme = createTheme({ typography: { fontFamily: 'inherit' }, palette: { primary: { main: '#155e4b' } } })

export function ModernAnalyticsGrid({ ideas, metric, metricLabel, squadName, openIdea }: Props) {
  const columns: GridColDef<Idea>[] = [
    { field: 'title', headerName: 'IDEIA', flex: 1.5, minWidth: 220 },
    { field: 'squadId', headerName: 'SQUAD', flex: .7, minWidth: 130, valueGetter: (_value, row) => squadName(row.squadId) },
    { field: 'status', headerName: 'ETAPA', flex: .8, minWidth: 150 },
    { field: metric, headerName: metricLabel.toUpperCase(), type: 'number', minWidth: 150, valueFormatter: (value: number) => formatBRL(value) },
  ]
  return <ThemeProvider theme={theme}><div className="ila-data-grid" data-component-source="mui-x:data-grid"><DataGrid rows={ideas} columns={columns} density="compact" disableRowSelectionOnClick pageSizeOptions={[5, 10]} initialState={{ pagination: { paginationModel: { pageSize: 5, page: 0 } } }} onRowClick={(params: GridRowParams<Idea>) => openIdea(params.row)} aria-label="Registro analítico de oportunidades" sx={{ border: 0, fontFamily: 'inherit', '& .MuiDataGrid-columnHeaders': { background: '#f4f6f3' }, '& .MuiDataGrid-row': { cursor: 'pointer' }, '& .MuiDataGrid-cell:focus, & .MuiDataGrid-columnHeader:focus': { outline: '2px solid #155e4b', outlineOffset: -2 } }}/></div></ThemeProvider>
}
