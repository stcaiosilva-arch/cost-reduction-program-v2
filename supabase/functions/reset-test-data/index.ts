import { createClient } from 'npm:@supabase/supabase-js@2.57.0'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return Response.json({ error: 'Método não permitido.' }, { status: 405, headers: corsHeaders })

  try {
    const url = Deno.env.get('SUPABASE_URL')
    const publishableKey = Deno.env.get('SUPABASE_ANON_KEY')
    const secretKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const authorization = request.headers.get('Authorization')
    if (!url || !publishableKey || !secretKey || !authorization) throw new Error('Configuração ou sessão ausente.')

    const userClient = createClient(url, publishableKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } })
    const adminClient = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const token = authorization.replace(/^Bearer\s+/i, '')
    const { data: authData, error: authError } = await userClient.auth.getUser(token)
    if (authError) return Response.json({ error: 'Sessão inválida.' }, { status: 401, headers: corsHeaders })
    const { data: callerProfile, error: profileError } = await userClient.from('profiles').select('role').eq('id', authData.user.id).single()
    if (profileError || callerProfile?.role !== 'ADMIN') return Response.json({ error: 'Somente administradores podem limpar dados.' }, { status: 403, headers: corsHeaders })

    const body = await request.json() as { confirmation?: string }
    const { data: evidenceRows, error: evidenceReadError } = await adminClient.from('idea_attachments').select('storage_path')
    if (evidenceReadError) throw evidenceReadError
    const { data, error } = await userClient.rpc('reset_test_data', { confirmation: body.confirmation ?? '' })
    if (error) return Response.json({ error: error.message }, { status: error.code === '42501' ? 403 : 400, headers: corsHeaders })

    const reportPaths = Array.isArray(data?.storagePaths) ? data.storagePaths.filter((path: unknown): path is string => typeof path === 'string') : []
    const evidencePaths = (evidenceRows ?? []).map((row) => row.storage_path).filter((path): path is string => typeof path === 'string')
    const warnings: string[] = []; let removedFiles = 0
    for (const [bucket, paths] of [['generated-reports', reportPaths], ['idea-evidence', evidencePaths]] as const) {
      for (let index = 0; index < paths.length; index += 100) {
        const batch = paths.slice(index, index + 100)
        const { data: removed, error: storageError } = await adminClient.storage.from(bucket).remove(batch)
        if (storageError) warnings.push(storageError.message)
        else removedFiles += removed?.length ?? 0
      }
    }

    return Response.json({ deleted: data?.deleted ?? {}, removedFiles, storageWarnings: warnings }, { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  } catch (reason) {
    return Response.json({ error: reason instanceof Error ? reason.message : 'Falha inesperada.' }, { status: 500, headers: corsHeaders })
  }
})
