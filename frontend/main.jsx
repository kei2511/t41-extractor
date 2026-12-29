import Review from './Review.jsx'
import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Sun,Moon,CircleHelp,RotateCcw,CloudUpload,FilePlus2,Files,Copy,Printer,FileDown,Download,ShieldCheck,ScanText,FileText,X,Bold,Italic,ChevronRight} from 'lucide-react'
import '@fontsource-variable/plus-jakarta-sans'
import './style.css'

function Upload({template=false}){
  const type=template?'docx':'pdf'
  return <div>
    <div className="label flex items-center gap-2">{template?'Template T.4.2':'Rencana SIT T.4.1'}{template?<small>Opsional</small>:<span className="text-red-600">*</span>}</div>
    <label id={'drop-zone-'+type} className={'zone '+(template?'compact':'')}>
      <input type="file" id={'file-'+type} accept={template?'.docx':'.pdf,.docx'} aria-label={template?'Template T.4.2':'Rencana SIT T.4.1'}/>
      {template?<FilePlus2 size={24}/>:<span className="cloud"><CloudUpload size={28}/></span>}
      <span id={type+'-filename'}></span>
      <span className="prompt">{template?<><b>Pilih template</b> atau seret ke sini</>:<>Seret dokumen ke sini atau <b>pilih file</b></>}
      <em>{template?'DOCX':'PDF atau DOCX'}</em></span>
    </label>
  </div>
}

function Paper(){
 return <svg width="148" height="113" viewBox="0 0 148 113" fill="none" aria-hidden="true">
 <ellipse cx="73" cy="99" rx="54" ry="6" fill="#94a3b8" opacity=".14"/>
 <g stroke="#cbd3df" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
 <rect x="38" y="19" width="56" height="75" rx="6" fill="#edf1f7" transform="rotate(-11 66 56)"/>
 <path d="M55 10h36l17 17v58q0 6-6 6H55q-6 0-6-6V16q0-6 6-6Z" fill="white"/>
 <path d="M91 10v12q0 5 5 5h12" fill="#edf1f7"/>
 <path d="M61 30h14" stroke="#ee6671" strokeWidth="4"/>
 <path d="M61 43h34M61 53h26M61 63h17M61 73h12" strokeWidth="3"/>
 <path d="M22 42h8m-4-4v8m95-3h6m-3-3v6M17 74h4"/>
 <path d="M108 84l13 13" stroke="#ce233d" strokeWidth="7"/>
 <circle cx="96" cy="72" r="18" fill="#fff1f2" fillOpacity=".85" stroke="#df3048" strokeWidth="4"/>
 <path d="M87 72a9 9 0 0 1 9-9" stroke="#f68995" strokeWidth="3"/>
 </g></svg>
}

function App(){
 const [dark,theme]=useState(localStorage.theme==='dark')
 const [auto,numbering]=useState(true)
 useEffect(()=>{

   async function load(){
     for(const path of ['libs/pdf.min','libs/jszip.min','libs/dictionary','engine']){
       await new Promise((resolve,reject)=>{
         const script=document.createElement('script')
         script.src='./'+path+'.js'
         script.onload=resolve
         script.onerror=reject
         document.body.append(script)
       })
     }
     document.querySelector('main').inert=false
   }
   load().catch(()=>alert('Modul gagal dimuat. Muat ulang halaman.'))
 },[])
 return <div className={dark?'dark':''}>
 <header><div className="wrap flex items-center gap-4">
 <strong className="brand flex items-center gap-2"><svg width="34" height="34" viewBox="0 0 36 36" fill="currentColor"><path d="M0 11 18 1l18 10-18 10zM0 18l5-3 13 7.3L31 15l5 3-18 10zM0 25l5-3 13 7.3L31 22l5 3-18 10z"/></svg>SIMATA</strong>
 <span className="crumb hidden sm:flex items-center gap-3">Pengujian SIT <ChevronRight/> <strong>Ekstraksi T.4.1</strong></span>
 <button className="ml-auto" onClick={()=>document.querySelector('dialog').showModal()}><CircleHelp/>Panduan</button>
 <button className="icon" title="Ganti tema" onClick={()=>{localStorage.theme=dark?'light':'dark';theme(!dark)}}>{dark?<Sun/>:<Moon/>}</button>
 </div></header>
 <main className="wrap" inert>
 <div className="intro flex items-center justify-between gap-3"><div><h1>Ekstraksi Ruang Lingkup</h1>
 <p>Pindahkan ruang lingkup dari Rencana SIT (T.4.1) ke Laporan SIT (T.4.2).</p></div>
 <button className="outlineBtn" id="btn-clear" onClickCapture={e=>{if(!confirm('Hapus hasil ekstraksi dan edit sesi ini? Template tetap dipilih.'))e.stopPropagation()}}><RotateCcw/>Reset</button></div>
 <div className="workspace grid gap-6">
 <section><h2><i><Files/></i>Dokumen sumber</h2>
 <div className="uploads grid gap-6"><Upload/><Upload template/></div></section>
 <section className="flex flex-col"><h2><i><ScanText/></i>Hasil ekstraksi <small id="item-count">0 item</small>
 <span hidden><span id="source-badge"/></span></h2>
 <div className="tabs flex"><button id="tab-31" className="active">3.1 Fungsi diuji</button><button id="tab-32">3.2 Fungsi tidak diuji</button><button id="tab-all">Semua</button></div>
 <div className="relative grow">
 <div id="result-text" data-word-layout="" contentEditable role="textbox" aria-label="Hasil ekstraksi" />
 <div className="empty"><Paper/><strong>Belum ada hasil ekstraksi</strong><p>Unggah dokumen T.4.1 untuk melihat hasilnya di sini.</p></div></div>
 <div className="tools flex items-center gap-2">
 {[[Bold,'bold','Tebal'],[Italic,'italic','Miring']].map(([Icon,cmd,title])=><button key={cmd} title={title} onMouseDown={e=>e.preventDefault()} onClick={()=>{document.getElementById('result-text').focus();document.execCommand(cmd)}}><Icon/></button>)}
 <button className="ml-auto" id="btn-copy" disabled><Copy/>Salin</button><button id="btn-download-txt" disabled><FileDown/>TXT</button><button id="btn-print-pdf" disabled><Printer/>PDF</button>
 </div><Review/></section></div>
 <section className="export flex flex-wrap items-center gap-4"><i><FileText/></i><div className="mr-auto"><h3>Laporan SIT T.4.2</h3><p>Tambahkan template untuk mengunduh laporan Word.</p></div>
 <select id="numbering-mode" aria-label="Penomoran" value={auto?'auto':'original'} onChange={e=>numbering(e.target.value==='auto')}><option value="auto">Penomoran otomatis</option><option value="original">Penomoran asli</option></select>
 {['-autolist',''].map((suffix,index)=><button key={suffix} hidden={auto!==!index} className="primary" disabled id={'btn-inject-docx'+suffix}><Download/>Unduh T.4.2</button>)}</section>
 <footer className="flex justify-center items-center gap-2"><ShieldCheck/>Ekstraksi dokumen berjalan di browser Anda.</footer>
 </main>
 <dialog><form method="dialog"><button title="Tutup" className="float-right"><X/></button></form><h3>Panduan ekstraksi</h3>
 <ol className="list-decimal pl-5"><li>Pilih PDF atau DOCX T.4.1. Ekstraksi berjalan otomatis.</li><li>Periksa bagian 3.1 dan 3.2. Klik teks untuk mengedit, lalu salin atau ekspor tab aktif.</li><li>Untuk laporan Word, pilih template DOCX T.4.2 dan gunakan penomoran otomatis atau pertahankan nomor asli.</li></ol><p>Hasil tersimpan di browser ini. Gunakan Reset untuk membersihkannya.</p></dialog>
 <div id="toast" role="status"/></div>
}
createRoot(document.getElementById('root')).render(<App/>)
