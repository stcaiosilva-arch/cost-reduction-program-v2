import type { LucideIcon } from 'lucide-react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { motion } from 'motion/react'

export function KPICard({ label, value, hint, icon: Icon, trend, tone = 'blue' }: { label: string; value: string; hint: string; icon: LucideIcon; trend?: number; tone?: 'blue' | 'green' | 'amber' | 'red' }) {
  return <motion.article className="kpi-card" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
    <div className={`kpi-icon kpi-${tone}`}><Icon size={19}/></div>
    <div className="kpi-copy"><span>{label}</span><strong>{value}</strong><small>{trend !== undefined && <b className={trend >= 0 ? 'positive' : 'negative'}>{trend >= 0 ? <ArrowUpRight size={12}/> : <ArrowDownRight size={12}/>} {Math.abs(trend)}%</b>}{hint}</small></div>
  </motion.article>
}
