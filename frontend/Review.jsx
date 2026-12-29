import {spellingHints,isSectionSplit} from './spelling.mjs'
import reviewPrompt from '../backend/review-prompt.txt?raw'
import React, {useState} from 'react'

export default function Review(){
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [items,setItems]=useState([])
  const [raw,setRaw]=useState(null)
  const [expanded,setExpanded]=useState(false)
  const [checked,setChecked]=useState(false)
  function resetReview(){
    setItems([])
    setRaw(null)
    setExpanded(false)
    setChecked(false)
    setMessage('')
  }
  const [host,setHost]=useState(localStorage.getItem('ollama-ip') || '')
  const [models,setModels]=useState([])
  const [model,setModel]=useState('')
  function address(){
    const input=host.trim()
    const url=new URL(input.includes('://')?input:'http://'+input)
    if (!['http:','https:'].includes(url.protocol) || url.username || url.password || url.pathname!=='/' || url.search || url.hash) throw Error('Isi alamat komputer Ollama saja.')
    if (!url.port) url.port='11434'
    return url.origin+'/api/'
  }
  async function connect(){
    setBusy(true)
    setModels([])
    setModel('')
    resetReview()
    setMessage('Mencari model…')
    try {
      const response=await fetch(address()+'tags',{signal:AbortSignal.timeout(6000)})
      if (!response.ok) throw Error()
      const {models:available}=await response.json()
      const names=available.map(item=>item.name)
      setModels(names)
      setModel(names.includes(localStorage.getItem('ollama-model'))?localStorage.getItem('ollama-model'):names[0] || '')
      localStorage.setItem('ollama-ip',host)
      setMessage(names.length?'Terhubung.':'Terhubung. Unduh satu model di komputer Ollama dulu.')
    } catch {setMessage('Belum terhubung. Cek alamat, jaringan, dan izin akses browser di Ollama.')}
    finally {setBusy(false)}
  }
  async function review(){
    const editor=document.getElementById('result-text')
    const snapshot=editor.innerText.trim()
    const paragraphs=window.T42ScopeBridge?.reviewParagraphs?.() || []
    const lines=paragraphs.length ? paragraphs : snapshot.split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map(text=>({text,context:null}))
    resetReview()
    if (!lines.length || document.getElementById('btn-copy').disabled) {
      setMessage('Tampilkan hasil ekstraksi terlebih dahulu.')
      return
    }
    setBusy(true)
    setMessage('Sedang memeriksa teks…')
    try {
      const direct=Boolean(host.trim())
      const answers=[]
      const corrections=lines.flatMap(({text,context},i)=>spellingHints(text,context).map(s=>({...s,line:i+1})))
      setItems([...corrections])
      let filtered=0
      for (const [index,{text,context}] of lines.entries()){
        setMessage('Memeriksa baris '+(index+1)+' dari '+lines.length+'…')
        const payload=direct?{model,stream:false,format:'json',messages:[
           {role:'system',content:reviewPrompt},
          {role:'user',content:JSON.stringify({text,context})}
        ]}:{text,context}
        const res=await fetch(direct?address()+'chat':'./api/review.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(120000)})
        const data=await res.json()
        if (editor.innerText.trim()!==snapshot) throw new Error('Teks berubah. Periksa kembali.')
        const answer=direct ? data?.message?.content : data?.raw
        if (typeof answer==='string') {
          answers.push('Baris '+(index+1)+' — '+text+'\n'+answer)
          setRaw(answers.join('\n\n'))
        }
        if (!res.ok) throw new Error(data?.error || 'Pemeriksaan gagal.')
        const invalid='AI sudah menjawab, tapi format sarannya tidak bisa dibaca.'
        let suggestions=data?.suggestions
        if (direct){
          try {suggestions=JSON.parse(answer)?.suggestions} catch {throw Error(invalid)}
        }
        if (!Array.isArray(suggestions) || !suggestions.every(s=>
          typeof s?.before==='string' && s.before.trim() && text.includes(s.before) &&
          ((typeof s.after==='string' && s.after.trim() && s.before!==s.after) || (typeof s.note==='string' && s.note.trim())))) throw Error(invalid)
        for(const suggestion of suggestions){
          if(isSectionSplit(suggestion)){filtered++;continue}
          if(corrections.some(s=>s.line===index+1 && s.origin && !suggestion.note && suggestion.before.includes(s.before))) continue
          corrections.push({...suggestion,line:index+1})
        }
        setItems([...corrections])
      }
      setItems(corrections)
      setMessage(corrections.length ? corrections.length+' saran perbaikan.' : filtered ? 'Saran model tidak didukung acuan. Lihat jawaban AI untuk detail.' : 'Tidak ada saran dari AI atau pemeriksa ejaan.')
    } catch(error){
      setMessage(error instanceof SyntaxError?'Respons server tidak bisa dibaca.':error.message)
    } finally {setBusy(false);setChecked(true)}
  }
  return <details className="ai-review"><summary>Periksa dengan AI</summary>
    <label>Alamat komputer Ollama <input placeholder="192.168.1.50" value={host} disabled={busy} onChange={e=>{setHost(e.target.value);setModels([]);setModel('');resetReview()}}/></label>
    <button className="outlineBtn" disabled={busy || !host.trim()} onClick={connect}>Hubungkan</button>
    {models.length>0 && <label> Model <select value={model} disabled={busy} onChange={e=>{resetReview();setModel(e.target.value);localStorage.setItem('ollama-model',e.target.value)}}>{models.map(name=><option key={name}>{name}</option>)}</select></label>}
    <p>Teks pada tab aktif akan dikirim ke server Ollama.</p>
    <button className="outlineBtn" disabled={busy || Boolean(host.trim() && !model)} onClick={review}>{checked?'Coba lagi':'Periksa teks'}</button>
    <p role="status">{message}</p>
    {items.map((item,i)=><p key={i}>Baris {item.line} · {item.origin || 'AI'} · {item.note ? <>{item.before} — {item.note}</> : <><del>{item.before}</del> → <strong>{item.after}</strong></>}</p>)}
    {raw!==null && <button className="outlineBtn" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'Tutup jawaban AI':'Lihat jawaban AI'}</button>}
    {expanded && <pre className="ai-answer">{raw || '(Jawaban kosong)'}</pre>}
  </details>
}
