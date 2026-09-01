import { useEffect, useId, useRef, useState, type DragEvent, type KeyboardEvent } from 'react'
import { ImagePlus, LockKeyhole, RefreshCw, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import type { IdeaAttachment, IdeaEvidenceChange } from '../../types/domain'
import { cn } from '../../lib/utils/formatters'
import { IDEA_PHOTO_ACCEPT, validateIdeaPhoto } from './ideaPhoto'

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(Math.round(bytes / 1024), 1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

interface IdeaPhotoUploadProps {
  label: string
  description: string
  current?: IdeaAttachment
  value: IdeaEvidenceChange
  disabled?: boolean
  onChange: (value: IdeaEvidenceChange) => void
}

export function IdeaPhotoUpload({ label, description, current, value, disabled = false, onChange }: IdeaPhotoUploadProps) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const selected = value instanceof File ? value : undefined
  const displayed = value === null ? undefined : selected ?? current
  const displayedName = selected?.name ?? current?.fileName
  const displayedSize = selected?.size ?? current?.sizeBytes ?? 0
  const [localPreview, setLocalPreview] = useState<string>()

  useEffect(() => {
    if (!selected) { setLocalPreview(undefined); return }
    const url = URL.createObjectURL(selected)
    setLocalPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [selected])

  const choose = (file?: File) => {
    if (!file || disabled) return
    const error = validateIdeaPhoto(file)
    if (error) { toast.error(error); return }
    onChange(file)
  }
  const openPicker = () => { if (!disabled) inputRef.current?.click() }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!disabled && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); openPicker() }
  }
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault(); setDragging(false); choose(event.dataTransfer.files[0])
  }

  return <section className={cn('idea-photo-card', dragging && 'dragging', disabled && 'disabled')} aria-labelledby={`${inputId}-title`}>
    <div className="idea-photo-heading">
      <div><strong id={`${inputId}-title`}>{label}</strong><p>{description}</p></div>
      {disabled && <LockKeyhole size={16} aria-hidden="true"/>}
    </div>
    <div className="idea-photo-drop" role="button" tabIndex={disabled ? -1 : 0} aria-disabled={disabled} onClick={openPicker} onKeyDown={onKeyDown} onDragEnter={(event) => { event.preventDefault(); if (!disabled) setDragging(true) }} onDragOver={(event) => event.preventDefault()} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
      {displayed ? <img src={localPreview ?? current?.previewUrl} alt={`Pré-visualização da foto ${label.toLowerCase()}`}/> : <div className="idea-photo-empty">{disabled ? <LockKeyhole size={34}/> : <ImagePlus size={42}/>}<strong>{disabled ? 'Disponível após criar a ideia' : 'Clique ou arraste uma imagem'}</strong><span>{disabled ? 'Edite o registro para adicionar o resultado.' : 'JPG, PNG ou WebP · máximo 10 MB'}</span></div>}
    </div>
    <input ref={inputRef} id={inputId} className="sr-only" type="file" accept={IDEA_PHOTO_ACCEPT} disabled={disabled} onChange={(event) => { choose(event.target.files?.[0]); event.target.value = '' }}/>
    <footer className="idea-photo-footer">
      <div>{displayed ? <><strong>{displayedName}</strong><span>{formatSize(displayedSize)}</span></> : <span>Nenhuma imagem selecionada</span>}</div>
      {!disabled && <div className="idea-photo-actions"><button type="button" aria-label={displayed ? `Trocar foto ${label}` : `Selecionar foto ${label}`} onClick={openPicker}>{displayed ? <RefreshCw size={15}/> : <ImagePlus size={15}/>}</button>{displayed && <button type="button" className="danger" aria-label={`Remover foto ${label}`} onClick={() => onChange(current ? null : undefined)}><Trash2 size={15}/></button>}</div>}
    </footer>
  </section>
}
