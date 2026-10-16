import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../../app/providers/AuthProvider'
import { dataService } from '../../services'
import { normalizePartNumber, normalizeValue } from '../../lib/part-volume/normalizer'
import type { PartVolumeCalculationResult, PartVolumeCatalog, PartVolumePart } from '../../types/part-volume'

export function usePartVolume() {
  const {profile}=useAuth()
  const [catalog,setCatalog]=useState<PartVolumeCatalog>({years:[],rules:[],imports:[]})
  const [result,setResult]=useState<PartVolumeCalculationResult|null>(null), [suggestions,setSuggestions]=useState<PartVolumePart[]>([])
  const [loading,setLoading]=useState(false),[error,setError]=useState(''),[searched,setSearched]=useState(false)
  const sequence=useRef(0)
  const reload=useCallback(async()=>{if(!profile)return;try{setCatalog(await dataService.getPartVolumeCatalog(profile));setError('')}catch(reason){setError(reason instanceof Error?reason.message:String((reason as {message?:string})?.message??reason))}},[profile])
  useEffect(()=>{void reload()},[reload])
  useEffect(()=>()=>{sequence.current++},[])
  const search=async(query:string,year:number,partId?:string)=>{
    if(!profile)return
    const request=++sequence.current
    setLoading(true);setError('');setResult(null);setSuggestions([]);setSearched(true)
    try {
      let id=partId
      if(!id) {
        const found=await dataService.searchPartVolumeParts(query,profile)
        const literal=found.filter(p=>normalizeValue(p.partNumber)===normalizeValue(query))
        const exact=literal.length?literal:found.filter(p=>p.searchKey===normalizePartNumber(query))
        if(exact.length!==1){if(request===sequence.current)setSuggestions(found);return}
        id=exact[0].id
      }
      const next=await dataService.calculatePartAnnualVolume(id,year,profile)
      if(request===sequence.current)setResult(next)
    }catch(reason){if(request===sequence.current)setError(reason instanceof Error?reason.message:String((reason as {message?:string})?.message??reason))}
    finally{if(request===sequence.current)setLoading(false)}
  }
  const invalidate=()=>{sequence.current++;setResult(null);setSuggestions([]);setSearched(false);setLoading(false)}
  return {catalog,result,suggestions,loading,error,searched,search,reload,invalidate}
}
