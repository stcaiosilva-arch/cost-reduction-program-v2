import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import { useId, type ReactNode } from 'react'

export function Modal({ open, title, children, onClose }: { open: boolean; title: string; children: ReactNode; onClose: () => void }) {
  const titleId=useId()
  return <AnimatePresence>{open && <motion.div className="crp-modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={onClose}>
    <motion.div className="crp-modal" role="dialog" aria-modal="true" aria-labelledby={titleId} initial={{ scale: .96, y: 12 }} animate={{ scale: 1, y: 0 }} exit={{ scale: .96, y: 12 }} onMouseDown={(event) => event.stopPropagation()}>
      <div className="crp-modal-title"><h2 id={titleId}>{title}</h2><button type="button" aria-label="Fechar" onClick={onClose}><X size={20}/></button></div>{children}
    </motion.div>
  </motion.div>}</AnimatePresence>
}
