const commonTerms = ['pengelolaan', 'perencanaan', 'pelaksanaan', 'penilaian', 'fungsi', 'laporan', 'pengujian', 'pengaduan', 'aplikasi', 'informasi', 'pengguna', 'persetujuan']

function words(text) {
  return (text || '').match(/\p{L}+/gu) || []
}

// Use a nearby matching word as evidence that the source describes the same phrase.
function oneEdit(a,b) {
  if (Math.abs(a.length-b.length)>1) return false
  let i=0
  while(i<a.length && a[i]===b[i]) i++
  if(a.length===b.length) return a.slice(i+1)===b.slice(i+1) ||
    (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2))
  return a.length>b.length ? a.slice(i+1)===b.slice(i) : a.slice(i)===b.slice(i+1)
}

export function spellingHints(text,context) {
  const tokens=words(text)
  const source=words(context?.cuplikanSumber).map(w=>w.toLowerCase())
  const hints=[]
  for(const [index,before] of tokens.entries()){
    const word=before.toLowerCase()
    if(word.length<4 || before===before.toUpperCase() || source.includes(word) || commonTerms.includes(word)) continue
    const matches=source.filter((candidate,k)=>oneEdit(word,candidate) &&
      ((index>0 && source[k-1]===tokens[index-1].toLowerCase()) ||
       (index+1<tokens.length && source[k+1]===tokens[index+1].toLowerCase())))
    const candidates=[...new Set(matches)]
    // Without a source match, only restore a missing doubled letter in a known term.
    const fallback=commonTerms.filter(term=>term.replace(/(.)\1/g,'$1')===word)
    const choices=candidates.length?candidates:fallback
    if(choices.length!==1) continue
    const candidate=choices[0]
    const after=before[0]===before[0].toUpperCase()?candidate[0].toUpperCase()+candidate.slice(1):candidate
    if(!hints.some(h=>h.before===before)) hints.push({before,after,origin:candidates.length?'Teks sumber':'Kamus'})
  }
  return hints
}

export function isSectionSplit(suggestion){
  return typeof suggestion.note==='string' && /3\.1/.test(suggestion.note) && /3\.2/.test(suggestion.note) &&
    /(?:bagi|pecah|pisah|potong)\w*\s+(?:menjadi|ke|antar|dua)|(?:di|mem|me)(?:bagi|pecah|pisah|potong)/i.test(suggestion.note)
}
