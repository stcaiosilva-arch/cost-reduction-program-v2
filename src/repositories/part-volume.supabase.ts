import { supabase } from '../lib/supabase/client'
import type { PartVolumeRepository } from './contracts'
import type { PartVolumeCatalog, PartVolumeData, PartVolumeImportPayload, PartVolumeImportJob, PartVolumeMappingRule, PartVolumePart } from '../types/part-volume'
import { validateMapping, validatePayload } from '../lib/part-volume/validation'
export class SupabasePartVolumeRepository implements PartVolumeRepository {
  private volumeClient(){if(!supabase)throw new Error('Supabase não configurado.');return supabase}
  async getPartVolumeCatalog() {const {data,error}=await this.volumeClient().rpc('part_volume_catalog');if(error)throw error;return data as PartVolumeCatalog}
  async searchPartVolumeParts(query:string) {const {data,error}=await this.volumeClient().rpc('part_volume_search',{query});if(error)throw error;return data as PartVolumePart[]}
  async getPartVolumeData(partId:string,year:number) {const {data,error}=await this.volumeClient().rpc('part_volume_data',{part_id:partId,bp_year:year});if(error)throw error;return data as PartVolumeData}
  async importPartVolume(payload:PartVolumeImportPayload) {
    const validation=validatePayload(payload);if(validation.errors.length)throw new Error(validation.errors.join('\n'))
    const {data,error}=await this.volumeClient().rpc('part_volume_import',{payload});if(error)throw error;return data as PartVolumeImportJob
  }
  async previewPartVolumeImport(payload:PartVolumeImportPayload) {
    const {data,error}=await this.volumeClient().rpc('part_volume_preview',{payload});if(error)throw error;return data as {inserts:number;updates:number}
  }
  async savePartVolumeMapping(rule:PartVolumeMappingRule) {
    validateMapping(rule)
    const {error}=await this.volumeClient().from('part_volume_mapping_rules').upsert({id:rule.id,payload:{...rule,updatedAt:new Date().toISOString()}});if(error)throw error
  }
}
