import React, {useState} from 'react'

export default function Review(){
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [items,setItems]=useState([])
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
    setItems([])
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
    const text=editor.innerText.trim()
    setItems([])
    if (!text || document.getElementById('btn-copy').disabled) {
      setMessage('Tampilkan hasil ekstraksi terlebih dahulu.')
      return
    }
    setBusy(true)
    setMessage('Sedang memeriksa teks…')
    try {
      const direct=Boolean(host.trim())
      const payload=direct?{model,stream:false,format:'json',messages:[
        {role:'system',content:'Periksa typo dan spasi saja. Balas JSON {"suggestions":[{"before":"kutipan persis","after":"koreksi"}]}. Jika sudah benar kembalikan daftar kosong.'},
        {role:'user',content:text}
      ]}:{text}
      const res=await fetch(direct?address()+'chat':'./api/review.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(120000)})
      let data=await res.json()
      if (!res.ok) throw new Error(data.error || 'Pemeriksaan gagal.')
      if(direct) {
        try {data=JSON.parse(data.message.content)} catch {throw Error('Jawaban model tidak bisa dibaca.')}
        if(!Array.isArray(data?.suggestions)) throw Error('Jawaban model tidak sesuai.')
        data.suggestions=data.suggestions.filter(s=>typeof s?.before==='string' && s.before && text.includes(s.before) && typeof s.after==='string' && s.after && s.before!==s.after)
      }
      if (editor.innerText.trim()!==text) throw new Error('Teks berubah. Periksa kembali.')
      setItems(data.suggestions)
      setMessage(data.suggestions.length?'Saran untuk teks yang diperiksa. Kamu bisa mengeditnya di atas.':'Tidak ada saran.')
    } catch(error){
      setMessage(error instanceof SyntaxError?'Backend PHP belum siap.':error.message)
    } finally {setBusy(false)}
  }
  return <details className="ai-review"><summary>Periksa dengan AI</summary>
    <label>Alamat komputer Ollama <input placeholder="192.168.1.50" value={host} disabled={busy} onChange={e=>{setHost(e.target.value);setModels([]);setModel('');setItems([]);setMessage('')}}/></label>
    <button className="outlineBtn" disabled={busy || !host.trim()} onClick={connect}>Hubungkan</button>
    {models.length>0 && <label> Model <select value={model} disabled={busy} onChange={e=>{setModel(e.target.value);localStorage.setItem('ollama-model',e.target.value)}}>{models.map(name=><option key={name}>{name}</option>)}</select></label>}
    <p>Teks pada tab aktif akan dikirim ke server Ollama.</p>
    <button className="outlineBtn" disabled={busy || Boolean(host.trim() && !model)} onClick={review}>Periksa teks</button>
    <p role="status">{message}</p>
    {items.map((item,i)=><p key={i}><del>{item.before}</del> → <strong>{item.after}</strong></p>)}
  </details>
}
