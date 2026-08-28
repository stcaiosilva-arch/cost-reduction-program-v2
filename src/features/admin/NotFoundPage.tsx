import { FileQuestion } from 'lucide-react'
import { Link } from 'react-router-dom'
export default function NotFoundPage(){return <div className="state-panel min-h-[65vh]"><FileQuestion size={42}/><strong className="text-lg">Página não encontrada</strong><p>A rota solicitada não existe no Cost Reduction Program.</p><Link className="btn btn-primary btn-md" to="/dashboard">Voltar ao dashboard</Link></div>}
