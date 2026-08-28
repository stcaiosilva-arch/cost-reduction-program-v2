import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle } from 'lucide-react'

interface State { hasError: boolean; message: string }
export class ErrorBoundary extends Component<{children:ReactNode},State>{
  state:State={hasError:false,message:''}
  static getDerivedStateFromError(error:Error):State{return{hasError:true,message:error.message}}
  componentDidCatch(error:Error,info:ErrorInfo){console.error('Application boundary:',error,info.componentStack)}
  render(){if(this.state.hasError)return <div className="state-panel min-h-screen"><AlertTriangle size={34} className="text-red-600"/><strong>Algo não saiu como esperado.</strong><p>{this.state.message||'A aplicação encontrou um erro inesperado.'}</p><button className="btn btn-primary btn-md" onClick={()=>window.location.assign('/dashboard')}>Voltar ao dashboard</button></div>;return this.props.children}
}
