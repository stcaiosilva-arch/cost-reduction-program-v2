import { BrowserRouter } from 'react-router-dom'
import { AppProviders } from './app/providers/AppProviders'
import { AppRouter } from './app/router/AppRouter'
import { ErrorBoundary } from './components/feedback/ErrorBoundary'

export default function App(){return <ErrorBoundary><BrowserRouter><AppProviders><AppRouter/></AppProviders></BrowserRouter></ErrorBoundary>}
