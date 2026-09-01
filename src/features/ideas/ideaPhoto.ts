export const IDEA_PHOTO_MAX_BYTES = 10 * 1024 * 1024
export const IDEA_PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp'

export function validateIdeaPhoto(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return 'Use uma imagem JPG, PNG ou WebP.'
  if (file.size > IDEA_PHOTO_MAX_BYTES) return 'A imagem deve ter no máximo 10 MB.'
  return null
}
