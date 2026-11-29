'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { RefreshCw } from 'lucide-react'

/** Vuelve a consultar el servidor; permisos y filtrado se comprueban en cada petición. */
export function MobileRecordsRefresh(){
  const router=useRouter()
  useEffect(()=>{
    const refresh=()=>{if(document.visibilityState==='visible')router.refresh()}
    const id=window.setInterval(refresh,15000)
    window.addEventListener('focus',refresh)
    return()=>{window.clearInterval(id);window.removeEventListener('focus',refresh)}
  },[router])
  return <button type="button" className="text-button" onClick={()=>router.refresh()}
    style={{display:'inline-flex',gap:8,alignItems:'center'}}>
    <RefreshCw size={15}/>Actualizar registros
  </button>
}
