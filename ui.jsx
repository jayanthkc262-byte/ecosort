const {useState,useEffect,useRef}=React
const classes=['cardboard','glass','metal','paper','plastic','trash']
const kn={cardboard:'ರಟ್ಟಿನ ಪೆಟ್ಟಿಗೆ',glass:'ಗಾಜು',metal:'ಲೋಹ',paper:'ಕಾಗದ',plastic:'ಪ್ಲಾಸ್ಟಿಕ್',trash:'ಇತರೆ ತ್ಯಾಜ್ಯ',
  pending:'ಪರಿಶೀಲನೆ ಬೇಕು',accepted:'ಸ್ವೀಕೃತ',reviewed:'ಪರಿಶೀಲಿಸಲಾಗಿದೆ'}
const pct=x=>(x*100).toFixed(1)+'%'
async function api(path,options){
  const res=await fetch('/api/'+path,options)
  const data=await res.json()
  if(!res.ok) throw Error(data.detail||'Try again.')
  return data
}
function App(){
  const [local,setLocal]=useState(false)
  const t=(en,ka)=>local?ka:en, name=k=>local?kn[k]:k[0].toUpperCase()+k.slice(1)
  const [stats,setStats]=useState(null),[rows,setRows]=useState([])
  const [result,setResult]=useState(null),[choice,setChoice]=useState('')
  const [url,setUrl]=useState(''),[sample,setSample]=useState('')
  const [error,setError]=useState(''),[busy,setBusy]=useState(false)
  const picker=useRef(null)
  const refresh=()=>api('history').then(setRows).catch(e=>setError(e.message))
  useEffect(()=>{ refresh();api('evaluation').then(setStats).catch(e=>setError(e.message)) },[])
  useEffect(()=>()=>{if(url.startsWith('blob:')) URL.revokeObjectURL(url)},[url])
  useEffect(()=>{document.documentElement.lang=local?'kn':'en'},[local])
  async function run(file,k){
    if(busy||(!file&&!k)) return
    setError('');setBusy(true);setResult(null);setSample('');setUrl('')
    try{
      if(k)file=await (await fetch('/samples/'+k+'.jpg')).blob()
      if(file.size>8*1024*1024)throw Error('Choose a photo under 8 MB.')
      const data=await api('predict',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:file})
      setUrl(URL.createObjectURL(file));setSample(k)
      setResult(data);setChoice(data.label);await refresh()
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  async function save(){
    setBusy(true);setError('')
    try{
      const row=await api('history/'+result.id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({label:choice})})
      setResult({...result,...row});await refresh()
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  return <main>
    <nav><strong><i aria-hidden="true"><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M5 18C1 8 10 6 20 3c0 11-3 19-15 15ZM3 21 15 10M9 15v-4m1 3h5"/></svg></i> EcoSort</strong><div><a href="/docs" target="_blank" rel="noreferrer">API docs</a>
    <button onClick={()=>setLocal(!local)}>{local?'English':'ಕನ್ನಡ'}</button></div></nav>
    <header><div><h1>{t('What material is this?','ಇದು ಯಾವ ವಸ್ತು?')}</h1>
      <p>{t('Choose a sample or upload a photo of one item against a plain background.','ಮಾದರಿಯನ್ನು ಆರಿಸಿ ಅಥವಾ ಸರಳ ಹಿನ್ನೆಲೆಯ ಮೇಲೆ ಒಂದು ವಸ್ತುವಿನ ಫೋಟೋ ಹಾಕಿ.')}</p></div>
      {stats&&<div className="stat"><b>{pct(stats.accuracy)}</b>{t('Test accuracy','ಪರೀಕ್ಷಾ ನಿಖರತೆ')} · {stats.correct}/{stats.test}</div>}</header>
    {error&&<p className="error" role="alert">{error}</p>}
    <div className="grid">
    <section><h2>{t('Photo','ಫೋಟೋ')}</h2>
      <div className="preview" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();run(e.dataTransfer.files[0])}}>
        {url?<img src={url} alt={t("Current photo","ಆಯ್ದ ಫೋಟೋ")}/>:<div><span aria-hidden="true">⊕</span>{t('Drop a photo here','ಇಲ್ಲಿ ಫೋಟೋ ಹಾಕಿ')}</div>}
      </div>
      <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e=>{run(e.target.files[0]);e.target.value=''}}/>
      <div className="line"><button className="primary" disabled={busy} onClick={()=>picker.current.click()}>{t('Upload photo','ಫೋಟೋ ಹಾಕಿ')}</button>
      <small>JPG, PNG, WebP · 8 MB</small></div>
      <h3>{t('Try a sample','ಮಾದರಿ ಆರಿಸಿ')}</h3>
      <div className="samples">{classes.map(k=><button key={k} className={sample===k?'selected':''} disabled={busy} onClick={()=>run(null,k)}>
        <img src={'/samples/'+k+'.jpg'} alt=""/>{name(k)}</button>)}</div>
    </section>
    <section aria-live="polite"><h2>{t('Prediction','ಮುನ್ಸೂಚನೆ')}</h2>
      {result?<><div className="line"><strong className="big">{name(result.label)}</strong><b className="tag">{name(result.decision)}</b></div>
      {sample&&<p>{t('Sample label','ಮಾದರಿಯ ವರ್ಗ')} · <b>{name(sample)}</b></p>}
      <div className="scores">{Object.entries(result.scores).sort((a,b)=>b[1]-a[1]).map(([k,n])=>
        <div className="row" key={k}><span>{name(k)}</span><div className="track"><div style={{width:pct(n)}}/></div><b>{pct(n)}</b></div>)}</div>
      <small>{t('Scores below 80% are flagged for review. A high score can still be wrong.','80% ಕ್ಕಿಂತ ಕಡಿಮೆ ಅಂಕಗಳಿಗೆ ಪರಿಶೀಲನೆ ಬೇಕು. ಹೆಚ್ಚಿನ ಅಂಕವೂ ತಪ್ಪಿರಬಹುದು.')}</small>
      <hr/>{result.confirmed?<b>{t('Saved label','ಉಳಿಸಿದ ವರ್ಗ')} · {name(result.confirmed)}</b>:<>
      <label htmlFor="choice">{t('Which label is correct?','ಸರಿಯಾದ ವರ್ಗ ಯಾವುದು?')}</label>
      <div className="line"><select id="choice" value={choice} onChange={e=>setChoice(e.target.value)}>{classes.map(k=><option key={k} value={k}>{name(k)}</option>)}</select>
      <button className="primary" disabled={busy} onClick={save}>{t('Save review','ಉಳಿಸಿ')}</button></div></>}</>:
      <div className="empty"><b>{busy?t('Classifying…','ವರ್ಗೀಕರಣ…'):t('Waiting for a photo','ಫೋಟೋ ಆರಿಸಿ')}</b>
      <p>{t('Your result and scores for all six categories will appear here.','ಆರು ವರ್ಗಗಳ ಫಲಿತಾಂಶ ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತದೆ.')}</p></div>}
    </section></div>
    <section className="history"><h2>{t('Recent predictions','ಇತ್ತೀಚಿನ ಫಲಿತಾಂಶಗಳು')}</h2>
    {rows.length?<table><thead><tr>{['ID',t('Model','ಮಾದರಿ'),t('Score','ಅಂಕ'),t('Status','ಸ್ಥಿತಿ'),t('Your label','ನಿಮ್ಮ ವರ್ಗ')].map(v=><th key={v}>{v}</th>)}</tr></thead>
    <tbody>{rows.map(row=><tr key={row.id}><td>#{row.id}</td><td>{name(row.label)}</td><td>{pct(row.score)}</td><td>{name(row.decision)}</td><td>{row.confirmed?name(row.confirmed):'—'}</td></tr>)}</tbody></table>:
    <p>{t('No photos classified yet.','ಇನ್ನೂ ಯಾವುದೇ ಫೋಟೋ ವರ್ಗೀಕರಿಸಲಾಗಿಲ್ಲ.')}</p>}</section>
    <footer>{t('Local demo · Only prediction history is stored, never your photos. Reviews do not retrain the model.','ಸ್ಥಳೀಯ ಡೆಮೊ · ಅಂಕ ಮತ್ತು ವರ್ಗ ಮಾತ್ರ ಉಳಿಯುತ್ತವೆ. ಪರಿಶೀಲನೆಯಿಂದ ಮಾದರಿ ಬದಲಾಗುವುದಿಲ್ಲ.')}<br/>MobileNetV2 · TrashNet · Gary Thung &amp; Mindy Yang</footer>
  </main>
}
ReactDOM.createRoot(document.getElementById('root')).render(<App/>)
