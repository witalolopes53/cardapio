import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const supabaseUrl = 'https://hqxvifficctpdmsxmaoc.supabase.co'
const supabaseKey = 'sb_publishable_dLIdDXHPjAzRkr_BLV3bKA_JHw7Z_DB'

export const supabase = createClient(supabaseUrl, supabaseKey)
window.supabase = supabase