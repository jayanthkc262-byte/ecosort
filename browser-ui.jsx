import {predict, labels} from './engine/classifier.mjs'
const {useState,useEffect,useRef}=React
const sampleNames=['bottle',...labels]
const kn={cardboard:'ರಟ್ಟು',glass:'ಗಾಜು',metal:'ಲೋಹ',paper:'ಕಾಗದ',plastic:'ಪ್ಲಾಸ್ಟಿಕ್',trash:'ಇತರೆ ತ್ಯಾಜ್ಯ',bottle:'ಬಾಟಲಿ',
  pending:'ಪರಿಶೀಲನೆ ಬೇಕು',accepted:'ಸ್ವೀಕೃತ',reviewed:'ಪರಿಶೀಲಿಸಲಾಗಿದೆ'}
const pct=x=>(x*100).toFixed(x>.99||x<.01?2:1)+'%'
const key='ecosort-v1'
function history(){
  try {const rows=JSON.parse(sessionStorage.getItem(key)||'[]');return Array.isArray(rows)?rows:[]}
  catch{return []}
}
function App(){
  const [local,setLocal]=useState(false)
  const t=(en,ka)=>local?ka:en, name=k=>local?kn[k]:k[0].toUpperCase()+k.slice(1)
  const [rows,setRows]=useState(history),[result,setResult]=useState(null),[choice,setChoice]=useState('')
  const [url,setUrl]=useState('images/bottle.jpg'),[sample,setSample]=useState('bottle')
  const [error,setError]=useState(''),[busy,setBusy]=useState(true),[drag,setDrag]=useState(false)
  const picker=useRef(null),about=useRef(null),counter=useRef(0),lock=useRef(false)
  useEffect(()=>{run(null,'bottle',true)},[])
  useEffect(()=>()=>{if(url.startsWith('blob:')) URL.revokeObjectURL(url)},[url])
  useEffect(()=>{document.documentElement.lang=local?'kn':'en'},[local])
  useEffect(()=>{try {sessionStorage.setItem(key,JSON.stringify(rows))}catch{}},[rows])
  function remember(row){
    const entry={id:row.id,label:row.label,score:row.score,decision:row.decision,confirmed:row.confirmed}
    setRows(old=>[entry,...old.filter(x=>x.id!==row.id)].slice(0,20))
  }
  async function run(file,k,first=false){
    if(lock.current||(!file&&!k))return
    lock.current=true
    setDrag(false);setBusy(true);setError('');setResult(null)
    try{
      if(k){
        setSample(k);setUrl('images/'+k+'.jpg')
        const response=await fetch('images/'+k+'.jpg')
        if(!response.ok)throw Error('network')
        file=await response.blob()
      } else {
        if(file.size>8*1024*1024)throw Error('big')
        if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('invalid')
        setSample('');setUrl(URL.createObjectURL(file))
      }
      const data=await predict(file)
      const item={...data,id:Date.now()+'-'+counter.current++}
      setResult(item);setChoice(item.label)
      if(!first)remember(item)
    }catch(e){
      setError(e.message);setSample('');setUrl('')
    }finally{lock.current=false;setBusy(false)}
  }
  function review(){
    const row={...result,decision:'reviewed',confirmed:choice}
    setResult(row);remember(row)
  }
  const issues={big:t('Choose a file under 8 MB.','8 MB ಗಿಂತ ಕಡಿಮೆ ಗಾತ್ರದ ಫೋಟೋ ಆರಿಸಿ.'),
    invalid:t('Choose a readable JPEG, PNG or WebP photo.','JPEG, PNG ಅಥವಾ WebP ಫೋಟೋ ಆಯ್ಕೆಮಾಡಿ.'),
    size:t('Use an image at least 32 pixels on each side and up to 16 megapixels.','ಕನಿಷ್ಠ 32 ಪಿಕ್ಸೆಲ್ ಮತ್ತು ಗರಿಷ್ಠ 16 ಮೆಗಾಪಿಕ್ಸೆಲ್ ಫೋಟೋ ಆರಿಸಿ.')}
  return <main>
    <nav><strong><img width="36" height="36" alt="" src="mark.svg"/> EcoSort</strong>
    <div><button className="link" onClick={()=>about.current.showModal()}>{t('About the model','ಮಾದರಿಯ ಬಗ್ಗೆ')}</button>
    <button className="language" onClick={()=>setLocal(!local)}>{local?'English':'ಕನ್ನಡ'}</button></div></nav>
    <header><div><h1>{t('What material is this?','ಇದು ಯಾವ ವಸ್ತು?')}</h1>
      <p>{t('Try a sample or choose a photo of one item on a plain background.','ಮಾದರಿ ಆರಿಸಿ ಅಥವಾ ಸರಳ ಹಿನ್ನೆಲೆಯ ಮೇಲೆ ಒಂದು ವಸ್ತುವಿನ ಫೋಟೋ ಹಾಕಿ.')}</p></div>
      <div className="stat"><b>86.73%</b>{t('Test accuracy','ಪರೀಕ್ಷಾ ನಿಖರತೆ')} · 438/505</div></header>
    <div className="grid">
    <section><h2>{t('Photo','ಫೋಟೋ')}</h2>
      <div className={'preview'+(drag?' drag':'')} onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)}
        onDrop={e=>{e.preventDefault();setDrag(false);run(e.dataTransfer.files[0])}}>
        {url?<img src={url} alt={sample?name(sample):t('Your photo','ಆಯ್ದ ಫೋಟೋ')}/>:t('Drop a photo here','ಇಲ್ಲಿ ಫೋಟೋ ಹಾಕಿ')}
      </div>
      <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e=>{run(e.target.files[0]);e.target.value=''}}/>
      <div className="line"><button className="primary" disabled={busy} onClick={()=>picker.current.click()}>
      <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="2" y="4" width="20" height="16" rx="3"/><circle cx="8" cy="9" r="1.6"/><path d="m3 17 5-4 4 3 4-5 6 6"/></svg>
      {t('Upload photo','ಫೋಟೋ ಹಾಕಿ')}</button><small>JPG, PNG, WebP · 8 MB</small></div>
      <h3>{t('Try a sample','ಮಾದರಿ ಆರಿಸಿ')}</h3>
      <div className="samples">{sampleNames.map(k=><button key={k} aria-pressed={sample===k} className={sample===k?'selected':''} disabled={busy} onClick={()=>run(null,k)}>
        <img src={'images/'+k+'.jpg'} alt=""/>{name(k)}</button>)}</div>
    </section>
    <section aria-live="polite"><h2>{t('Prediction','ಮುನ್ಸೂಚನೆ')}</h2>
      {result?<><div className="line prediction"><strong className="big">{name(result.label)}</strong><b className={'tag '+result.decision}>{name(result.decision)}</b></div>
      <div className="scores">{Object.entries(result.scores).sort((a,b)=>b[1]-a[1]).map(([k,n])=>
        <div className="row" key={k}><span>{name(k)}</span><div className="track"><div style={{width:pct(n)}}/></div><b>{pct(n)}</b></div>)}</div>
      <small>{t('Scores below 80% are flagged for review. Even high scores can be wrong.','80% ಕ್ಕಿಂತ ಕಡಿಮೆ ಅಂಕಗಳಿಗೆ ಪರಿಶೀಲನೆ ಬೇಕು. ಹೆಚ್ಚಿನ ಅಂಕವೂ ತಪ್ಪಿರಬಹುದು.')}</small>
      <hr/>{result.confirmed?<b>{t('Saved label','ಉಳಿಸಿದ ವರ್ಗ')} · {name(result.confirmed)}</b>:<>
      <label htmlFor="choice">{t('Which label is correct?','ಸರಿಯಾದ ವರ್ಗ ಯಾವುದು?')}</label>
      <div className="line"><select id="choice" value={choice} onChange={e=>setChoice(e.target.value)}>{labels.map(k=><option key={k} value={k}>{name(k)}</option>)}</select>
      <button className="primary" disabled={busy} onClick={review}>{t('Save review','ಉಳಿಸಿ')}</button></div></>}</>:
      <div className="empty">{busy?<><div className="spin"/><b>{t('Classifying on this device…','ವರ್ಗೀಕರಣ…')}</b>
      <p>{t('The first prediction downloads an 11 MB model and runtime.','ಮೊದಲ ಬಾರಿ 11 MB ಡೌನ್ಲೋಡ್ ಆಗುತ್ತದೆ.')}</p></>:
      <><p role="alert">{issues[error]||t('The model could not start. Check your connection and use a recent browser.','ಇಂಟರ್ನೆಟ್ ಸಂಪರ್ಕವನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.')}</p>
      <button onClick={()=>run(null,'bottle')}>{t('Try the bottle','ಬಾಟಲಿ ಮಾದರಿ')}</button></>}</div>}
    </section></div>
    <div className="privacy"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="4" y="8" width="12" height="10" rx="2"/><path d="M6 8V6a4 4 0 0 1 8 0v2M10 12v3"/></svg>
    {t('Your photos stay on this device. Review history stays in this tab.','ಫೋಟೋಗಳು ನಿಮ್ಮ ಸಾಧನದಲ್ಲೇ ಇರುತ್ತವೆ. ಇತಿಹಾಸ ಈ ಟ್ಯಾಬ್‌ನಲ್ಲಿ ಮಾತ್ರ ಇರುತ್ತದೆ.')}</div>
    {rows.length>0&&<section className="history"><div className="line"><h2>{t('Recent predictions','ಇತ್ತೀಚಿನ ಫಲಿತಾಂಶಗಳು')}</h2>
    <button className="link" onClick={()=>setRows([])}>{t('Clear history','ಇತಿಹಾಸ ಅಳಿಸಿ')}</button></div>
    <table><thead><tr>{[t('Model','ಮಾದರಿ'),t('Score','ಅಂಕ'),t('Status','ಸ್ಥಿತಿ'),t('Your label','ನಿಮ್ಮ ವರ್ಗ')].map(v=><th key={v}>{v}</th>)}</tr></thead>
    <tbody>{rows.map(row=><tr key={row.id}><td>{name(row.label)}</td><td>{pct(row.score)}</td><td>{name(row.decision)}</td><td>{row.confirmed?name(row.confirmed):'—'}</td></tr>)}</tbody></table></section>}
    <footer>EcoSort &nbsp; / &nbsp; MobileNetV2 · TrashNet · ONNX Runtime Web</footer>
    <dialog ref={about} aria-labelledby="info"><div className="line"><h2 id="info">{t('About the model','ಮಾದರಿಯ ಬಗ್ಗೆ')}</h2><button onClick={()=>about.current.close()}>{t('Close','ಮುಚ್ಚಿ')}</button></div>
    <p>{t('EcoSort classifies one item into six categories. It uses a frozen MobileNetV2 feature extractor with a logistic regression classifier.','EcoSort ಒಂದು ವಸ್ತುವನ್ನು ಆರು ವರ್ಗಗಳಲ್ಲಿ ಒಂದಕ್ಕೆ ಸೇರಿಸುತ್ತದೆ. ಇದು MobileNetV2 ಮತ್ತು ಲಾಜಿಸ್ಟಿಕ್ ರಿಗ್ರೆಷನ್ ಬಳಸುತ್ತದೆ.')}</p>
    <p>{t('The Python model identified 438 of 505 held-out TrashNet images correctly. Scores in your browser can vary slightly. A score describes one prediction. Test accuracy measures performance across the full test set.','ಪರೀಕ್ಷೆಯ 505 ಚಿತ್ರಗಳಲ್ಲಿ 438 ಚಿತ್ರಗಳನ್ನು ಸರಿಯಾಗಿ ಗುರುತಿಸಲಾಗಿದೆ. ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಅಂಕಗಳು ಸ್ವಲ್ಪ ಬದಲಾಗಬಹುದು.')}</p>
    <p>{t('Results may be unreliable for multiple items, messy backgrounds or unknown materials. Check local recycling guidelines before disposal.','ಒಂದಕ್ಕಿಂತ ಹೆಚ್ಚು ವಸ್ತುಗಳಿದ್ದರೆ ಫಲಿತಾಂಶ ತಪ್ಪಾಗಬಹುದು. ಸ್ಥಳೀಯ ತ್ಯಾಜ್ಯ ವಿಂಗಡಣೆ ನಿಯಮಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.')}</p>
    <p>{t('The model runs in your browser. Reviews save up to 20 recent labels and scores in this tab and do not retrain the model.','ಮಾದರಿ ನಿಮ್ಮ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ನಡೆಯುತ್ತದೆ. ಈ ಟ್ಯಾಬ್‌ನಲ್ಲಿ ಇತ್ತೀಚಿನ 20 ಫಲಿತಾಂಶಗಳು ಮಾತ್ರ ಉಳಿಯುತ್ತವೆ.')}</p>
    <p><a href="./evaluation.json" target="_blank" rel="noopener">Test metrics</a> · <a href="./credits.txt" target="_blank" rel="noopener">Sources and licenses</a></p>
    </dialog>
  </main>
}
ReactDOM.createRoot(document.getElementById('root')).render(<App/>)
