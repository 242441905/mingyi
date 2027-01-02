const KEY='mingyi_diary_v8';
let diaries=load();
let editId=null;
let selectMode=false;
let selected=new Set();
let currentMood='😊';
let isEditing=false;

function load(){
  try{
    const d=JSON.parse(localStorage.getItem(KEY)||'[]');
    return d.map(x=>({...x,locked:!!x.locked}));
  }catch(e){return[]}
}
function save(){localStorage.setItem(KEY,JSON.stringify(diaries))}

function fmt(ts){
  const d=new Date(ts);
  const p=n=>String(n).padStart(2,'0');
  return `${d.getFullYear()}.${p(d.getMonth()+1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function esc(s){
  if(!s)return'';
  return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

/* ===== 自绘对话框 ===== */
function showDialog(opts){
  return new Promise(resolve=>{
    const dlg=document.getElementById('dlg');
    const icon=document.getElementById('dlgIcon');
    const title=document.getElementById('dlgTitle');
    const msg=document.getElementById('dlgMsg');
    const actions=document.getElementById('dlgActions');

    icon.textContent=opts.icon||'💬';
    title.textContent=opts.title||'提示';
    msg.textContent=opts.message||'';
    actions.innerHTML='';

    const close=val=>{
      dlg.classList.remove('show');
      resolve(val);
    };

    if(opts.type==='confirm'||opts.type==='danger'){
      const cancel=document.createElement('button');
      cancel.className='dlg-btn-cancel';
      cancel.textContent=opts.cancelText||'取消';
      cancel.onclick=()=>close(false);
      actions.appendChild(cancel);

      const ok=document.createElement('button');
      ok.className=opts.type==='danger'?'dlg-btn-danger':'dlg-btn-ok';
      ok.textContent=opts.okText||'确定';
      ok.onclick=()=>close(true);
      actions.appendChild(ok);
    }else{
      const ok=document.createElement('button');
      ok.className='dlg-btn-ok';
      ok.textContent=opts.okText||'好的';
      ok.onclick=()=>close(true);
      actions.appendChild(ok);
    }

    dlg.classList.add('show');

    const onKey=e=>{
      if(!dlg.classList.contains('show'))return;
      if(e.key==='Escape'){
        document.removeEventListener('keydown',onKey);
        close(false);
      }
      if(e.key==='Enter'){
        document.removeEventListener('keydown',onKey);
        close(true);
      }
    };
    document.addEventListener('keydown',onKey);

    dlg.onclick=e=>{
      if(e.target===dlg){
        document.removeEventListener('keydown',onKey);
        close(false);
      }
    };
  });
}

function toast(message,icon='💬',title='提示'){
  return showDialog({type:'alert',icon,title,message,okText:'好的'});
}
function confirmBox(message,title='确认操作',icon='❓'){
  return showDialog({type:'confirm',icon,title,message,okText:'确定',cancelText:'取消'});
}
function dangerConfirm(message,title='危险操作',icon='⚠️'){
  return showDialog({type:'danger',icon,title,message,okText:'删除',cancelText:'取消'});
}

/* ===== 视图切换 ===== */
function switchView(name){
  document.querySelectorAll('.nav-btn').forEach(b=>{
    b.classList.toggle('active',b.dataset.view===name);
  });
  document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  if(name==='convert'){
    document.getElementById('viewConvert').classList.add('active');
  }else{
    document.getElementById('viewDiary').classList.add('active');
    renderList();
  }
}

/* ===== 日记 ===== */
function renderList(){
  const list=document.getElementById('list');
  const empty=document.getElementById('empty');
  const count=document.getElementById('count');
  const kw=document.getElementById('search').value.trim().toLowerCase();

  let arr=diaries.slice().sort((a,b)=>b.updatedAt-a.updatedAt);
  if(kw){
    arr=arr.filter(d=>
      (d.title||'').toLowerCase().includes(kw)||
      (d.content||'').toLowerCase().includes(kw)||
      (d.tags||[]).some(t=>t.toLowerCase().includes(kw))
    );
  }

  list.innerHTML='';
  if(arr.length===0){
    empty.classList.add('show');
    empty.querySelector('p').textContent=kw?'没有匹配的日记':'还没有日记';
  }else{
    empty.classList.remove('show');
  }

  arr.forEach(d=>{
    const card=document.createElement('div');
    card.className='card';
    if(d.locked)card.classList.add('locked');
    if(selected.has(d.id))card.classList.add('selected');

    const tags=(d.tags||[]).map(t=>`<span class="tag">#${esc(t)}</span>`).join('');
    const preview=(d.content||'').replace(/\n/g,' ').slice(0,90);
    const lockBadge=d.locked?'<span class="lock-badge">🔒 已锁定</span>':'';
    const checkHtml=selectMode?'<div class="card-check"></div>':'';

    card.innerHTML=`
      <div class="card-head">
        <div class="card-title-wrap">
          ${checkHtml}
          <span class="card-title">${esc(d.title||'无标题')}</span>
          ${lockBadge}
        </div>
        <span class="card-mood">${d.mood||'😊'}</span>
      </div>
      <div class="card-meta">
        <span>${fmt(d.updatedAt)}</span>
        <div class="card-tags">${tags}</div>
      </div>
      <div class="card-preview">${esc(preview)}${(d.content||'').length>90?'...':''}</div>
    `;

    card.onclick=()=>{
      if(selectMode){
        if(d.locked)return;
        if(selected.has(d.id))selected.delete(d.id);
        else selected.add(d.id);
        renderList();
        updateSelectBar();
      }else{
        openReader(d.id);
      }
    };

    list.appendChild(card);
  });

  count.textContent=kw?`${arr.length} / ${diaries.length} 篇`:`共 ${diaries.length} 篇`;
}

function updateSelectBar(){
  document.getElementById('selectedInfo').textContent=`已选 ${selected.size} 篇`;
  const all=diaries.filter(d=>!d.locked).length;
  const checkAll=document.getElementById('checkAll');
  checkAll.checked=all>0&&selected.size===all;
}

function toggleSelectMode(){
  selectMode=!selectMode;
  selected.clear();
  document.getElementById('btnSelect').classList.toggle('active',selectMode);
  document.getElementById('selectBar').classList.toggle('show',selectMode);
  renderList();
  updateSelectBar();
}

function toggleAll(checked){
  selected.clear();
  if(checked){
    diaries.forEach(d=>{if(!d.locked)selected.add(d.id)});
  }
  renderList();
  updateSelectBar();
}

async function deleteSelected(){
  if(selected.size===0){
    await toast('请先选择要删除的日记','📝','没有选中');
    return;
  }
  const ok=await dangerConfirm(`确定删除所选的 ${selected.size} 篇日记吗？删除后无法恢复。`,'删除确认');
  if(!ok)return;
  diaries=diaries.filter(d=>!selected.has(d.id));
  selected.clear();
  save();
  renderList();
  updateSelectBar();
}

function openReader(id){
  editId=id;
  isEditing=false;
  const modal=document.getElementById('modal');
  const box=modal.querySelector('.modal-box');
  const title=document.getElementById('modalTitle');
  const readView=document.getElementById('readView');
  const inputTitle=document.getElementById('inputTitle');
  const inputContent=document.getElementById('inputContent');
  const inputTags=document.getElementById('inputTags');
  const modalDate=document.getElementById('modalDate');
  const readFoot=document.getElementById('readFoot');
  const editFoot=document.getElementById('editFoot');
  const gearBtn=document.getElementById('gearBtn');
  const lockHint=document.getElementById('lockHint');
  const menuLockBtn=document.getElementById('menuLockBtn');

  box.classList.remove('editing');

  const d=diaries.find(x=>x.id===id);
  if(!d)return;
  title.textContent=d.title||'无标题';
  const tags=(d.tags||[]).map(t=>`<span class="tag">#${esc(t)}</span>`).join('');
  const updatedLine=d.updatedAt&&d.updatedAt!==d.createdAt
    ? `<span>修改于 ${fmt(d.updatedAt)}</span>`
    : '';
  readView.innerHTML=`
    <div class="read-title">${esc(d.title||'无标题')}</div>
    <div class="read-meta">
      <span>写于 ${fmt(d.createdAt)}</span>
      ${updatedLine}
      <span>${d.mood||'😊'}</span>
    </div>
    <div class="read-content">${esc(d.content||'')}</div>
    ${tags?`<div class="read-tags">${tags}</div>`:''}
  `;

  inputTitle.value=d.title||'';
  inputContent.value=d.content||'';
  inputTags.value=(d.tags||[]).join(',');
  modalDate.textContent=fmt(d.createdAt);
  currentMood=d.mood||'😊';

  gearBtn.style.display='block';
  menuLockBtn.textContent=d.locked?'🔓 解除锁定':'🔒 锁定不删除';
  document.getElementById('menuEditBtn').style.display=d.locked?'none':'block';
  document.getElementById('menuDeleteBtn').style.display=d.locked?'none':'block';
  lockHint.textContent=d.locked?'🔒 已锁定':'';

  document.querySelectorAll('.mood').forEach(m=>{
    m.classList.toggle('selected',m.dataset.m===currentMood);
  });

  readFoot.style.display='flex';
  editFoot.style.display='none';

  modal.classList.add('show');
}

function openEditor(){
  editId=null;
  isEditing=true;
  const modal=document.getElementById('modal');
  const box=modal.querySelector('.modal-box');
  const title=document.getElementById('modalTitle');
  const readView=document.getElementById('readView');
  const inputTitle=document.getElementById('inputTitle');
  const inputContent=document.getElementById('inputContent');
  const inputTags=document.getElementById('inputTags');
  const modalDate=document.getElementById('modalDate');
  const readFoot=document.getElementById('readFoot');
  const editFoot=document.getElementById('editFoot');
  const gearBtn=document.getElementById('gearBtn');
  const lockHint=document.getElementById('lockHint');

  box.classList.add('editing');
  title.textContent='写日记';
  readView.innerHTML='';
  inputTitle.value='';
  inputContent.value='';
  inputTags.value='';
  modalDate.textContent=fmt(Date.now());
  currentMood='😊';
  gearBtn.style.display='none';
  lockHint.textContent='';
  document.querySelectorAll('.mood').forEach(m=>m.classList.remove('selected'));
  document.querySelectorAll('.mood').forEach(m=>{if(m.dataset.m==='😊')m.classList.add('selected')});

  readFoot.style.display='none';
  editFoot.style.display='flex';

  modal.classList.add('show');
  setTimeout(()=>inputTitle.focus(),100);
}

function closeEditor(){
  document.getElementById('modal').classList.remove('show');
  document.getElementById('gearMenu').classList.remove('show');
  editId=null;
  isEditing=false;
}

function toggleGearMenu(e){
  e.stopPropagation();
  const menu=document.getElementById('gearMenu');
  const btn=document.getElementById('gearBtn');
  menu.classList.toggle('show');
  if(menu.classList.contains('show')){
    btn.classList.add('spin');
    setTimeout(()=>btn.classList.remove('spin'),400);
  }
}

document.addEventListener('click',function(e){
  const menu=document.getElementById('gearMenu');
  if(menu.classList.contains('show')&&!e.target.closest('.gear-menu')&&!e.target.closest('.gear-btn')){
    menu.classList.remove('show');
  }
});

function menuEdit(){
  document.getElementById('gearMenu').classList.remove('show');
  if(!editId)return;
  const d=diaries.find(x=>x.id===editId);
  if(!d||d.locked)return;
  isEditing=true;
  const box=document.getElementById('modal').querySelector('.modal-box');
  box.classList.add('editing');
  document.getElementById('modalTitle').textContent='编辑日记';
  document.getElementById('readFoot').style.display='none';
  document.getElementById('editFoot').style.display='flex';
  setTimeout(()=>document.getElementById('inputTitle').focus(),100);
}

function cancelEdit(){
  const d=diaries.find(x=>x.id===editId);
  if(!d){closeEditor();return}
  isEditing=false;
  const box=document.getElementById('modal').querySelector('.modal-box');
  box.classList.remove('editing');
  document.getElementById('modalTitle').textContent=d.title||'无标题';
  document.getElementById('inputTitle').value=d.title||'';
  document.getElementById('inputContent').value=d.content||'';
  document.getElementById('inputTags').value=(d.tags||[]).join(',');
  currentMood=d.mood||'😊';
  document.querySelectorAll('.mood').forEach(m=>{
    m.classList.toggle('selected',m.dataset.m===currentMood);
  });
  const tags=(d.tags||[]).map(t=>`<span class="tag">#${esc(t)}</span>`).join('');
  const updatedLine=d.updatedAt&&d.updatedAt!==d.createdAt
    ? `<span>修改于 ${fmt(d.updatedAt)}</span>`
    : '';
  document.getElementById('readView').innerHTML=`
    <div class="read-title">${esc(d.title||'无标题')}</div>
    <div class="read-meta">
      <span>写于 ${fmt(d.createdAt)}</span>
      ${updatedLine}
      <span>${d.mood||'😊'}</span>
    </div>
    <div class="read-content">${esc(d.content||'')}</div>
    ${tags?`<div class="read-tags">${tags}</div>`:''}
  `;
  document.getElementById('readFoot').style.display='flex';
  document.getElementById('editFoot').style.display='none';
}

function selectMoodEl(el){
  if(!isEditing)return;
  if(el.dataset.m===currentMood)return;
  document.querySelectorAll('.mood').forEach(m=>m.classList.remove('selected'));
  el.classList.add('selected');
  currentMood=el.dataset.m;
}

async function saveDiary(){
  const title=document.getElementById('inputTitle').value.trim();
  const content=document.getElementById('inputContent').value.trim();
  const tagsRaw=document.getElementById('inputTags').value.trim();

  if(!title&&!content){
    await toast('写点什么再保存吧 ✨','📝','内容为空');
    return;
  }

  const tags=tagsRaw?tagsRaw.split(/[,，、\s]+/).filter(t=>t.trim()):[];
  const now=Date.now();

  if(editId){
    const idx=diaries.findIndex(x=>x.id===editId);
    if(idx!==-1){
      if(diaries[idx].locked){
        await toast('该日记已锁定，无法修改','🔒','已锁定');
        return;
      }
      diaries[idx].title=title||'无标题';
      diaries[idx].content=content;
      diaries[idx].tags=tags;
      diaries[idx].mood=currentMood;
      diaries[idx].updatedAt=now;
    }
  }else{
    diaries.push({
      id:now,
      title:title||'无标题',
      content,
      tags,
      mood:currentMood,
      locked:false,
      createdAt:now,
      updatedAt:now
    });
  }

  save();
  closeEditor();
  renderList();
}

function menuToggleLock(){
  document.getElementById('gearMenu').classList.remove('show');
  if(!editId)return;
  const d=diaries.find(x=>x.id===editId);
  if(!d)return;
  d.locked=!d.locked;
  save();
  const menuLockBtn=document.getElementById('menuLockBtn');
  const lockHint=document.getElementById('lockHint');
  if(d.locked){
    menuLockBtn.textContent='🔓 解除锁定';
    lockHint.textContent='🔒 已锁定';
    document.getElementById('menuEditBtn').style.display='none';
    document.getElementById('menuDeleteBtn').style.display='none';
    if(isEditing)cancelEdit();
  }else{
    menuLockBtn.textContent='🔒 锁定不删除';
    lockHint.textContent='';
    document.getElementById('menuEditBtn').style.display='block';
    document.getElementById('menuDeleteBtn').style.display='block';
  }
  renderList();
}

async function menuDelete(){
  document.getElementById('gearMenu').classList.remove('show');
  if(!editId)return;
  const d=diaries.find(x=>x.id===editId);
  if(d&&d.locked){
    await toast('该日记已锁定，无法删除','🔒','已锁定');
    return;
  }
  const ok=await dangerConfirm('确定删除这篇日记吗？删除后无法恢复。','删除确认');
  if(!ok)return;
  diaries=diaries.filter(x=>x.id!==editId);
  save();
  closeEditor();
  renderList();
}

document.getElementById('search').addEventListener('input',renderList);

document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!document.getElementById('dlg').classList.contains('show')){
    closeEditor();
  }
  if((e.ctrlKey||e.metaKey)&&e.key==='s'){
    if(document.getElementById('modal').classList.contains('show')&&isEditing){
      e.preventDefault();
      saveDiary();
    }
  }
});

document.getElementById('modal').addEventListener('click',function(e){
  if(e.target===this)closeEditor();
});

/* ===== 心情拖动 ===== */
(function(){
  const moodsEl=document.getElementById('moods');
  if(!moodsEl)return;

  let dragging=false;
  let lastEl=null;
  let rafId=null;
  let pendingPoint=null;

  function elFromPoint(x,y){
    const el=document.elementFromPoint(x,y);
    return el&&el.classList.contains('mood')?el:null;
  }

  function applyPoint(){
    rafId=null;
    if(!pendingPoint)return;
    const el=elFromPoint(pendingPoint.x,pendingPoint.y);
    if(el&&el!==lastEl){
      lastEl=el;
      selectMoodEl(el);
    }
  }

  function schedulePoint(x,y){
    pendingPoint={x,y};
    if(rafId===null){
      rafId=requestAnimationFrame(applyPoint);
    }
  }

  function start(e){
    if(!isEditing)return;
    dragging=true;
    lastEl=null;
    moodsEl.classList.add('dragging');
    const p=e.touches?e.touches[0]:e;
    const el=elFromPoint(p.clientX,p.clientY);
    if(el){lastEl=el;selectMoodEl(el)}
    if(e.cancelable)e.preventDefault();
  }

  function move(e){
    if(!dragging)return;
    const p=e.touches?e.touches[0]:e;
    schedulePoint(p.clientX,p.clientY);
    if(e.cancelable)e.preventDefault();
  }

  function end(){
    if(!dragging)return;
    dragging=false;
    lastEl=null;
    moodsEl.classList.remove('dragging');
    if(rafId!==null){cancelAnimationFrame(rafId);rafId=null;}
    pendingPoint=null;
  }

  moodsEl.addEventListener('mousedown',start);
  document.addEventListener('mousemove',move);
  document.addEventListener('mouseup',end);

  moodsEl.addEventListener('touchstart',start,{passive:false});
  document.addEventListener('touchmove',move,{passive:false});
  document.addEventListener('touchend',end);
  document.addEventListener('touchcancel',end);
})();

/* ===== 文字转换 ===== */
let convMode='unicode';
let convLock=false;

const CONV_LABELS={
  unicode:['文字','Unicode 码点'],
  utf8:['文字','UTF-8 字节'],
  base64:['文字','Base64'],
  url:['文字','URL 编码']
};

function switchConvert(mode,el){
  convMode=mode;
  document.querySelectorAll('.ctab').forEach(t=>t.classList.remove('active'));
  el.classList.add('active');
  document.getElementById('cLeftLabel').textContent=CONV_LABELS[mode][0];
  document.getElementById('cRightLabel').textContent=CONV_LABELS[mode][1];
  document.getElementById('cLeft').value='';
  document.getElementById('cRight').value='';
  document.getElementById('cTip').textContent='左右任意一栏输入，自动转换';
}

function convToRight(text){
  if(!text)return '';
  switch(convMode){
    case 'unicode':
      return Array.from(text).map(c=>'U+'+c.codePointAt(0).toString(16).toUpperCase().padStart(4,'0')).join(' ');
    case 'utf8':
      return Array.from(new TextEncoder().encode(text)).map(b=>b.toString(16).toUpperCase().padStart(2,'0')).join(' ');
    case 'base64':
      return btoa(unescape(encodeURIComponent(text)));
    case 'url':
      return encodeURIComponent(text);
  }
}

function convToLeft(code){
  if(!code.trim())return '';
  try{
    switch(convMode){
      case 'unicode':
        return code.trim().split(/\s+/).map(p=>{
          const hex=p.replace(/^U\+/i,'');
          return String.fromCodePoint(parseInt(hex,16));
        }).join('');
      case 'utf8':{
        const bytes=code.trim().split(/\s+/).map(b=>parseInt(b,16));
        return new TextDecoder().decode(new Uint8Array(bytes));
      }
      case 'base64':
        return decodeURIComponent(escape(atob(code.trim())));
      case 'url':
        return decodeURIComponent(code.trim());
    }
  }catch(e){
    return null;
  }
}

function bindConvertInputs(){
  const left=document.getElementById('cLeft');
  const right=document.getElementById('cRight');
  const tip=document.getElementById('cTip');

  left.addEventListener('input',()=>{
    if(convLock)return;
    convLock=true;
    right.value=convToRight(left.value);
    tip.textContent='左右任意一栏输入，自动转换';
    convLock=false;
  });

  right.addEventListener('input',()=>{
    if(convLock)return;
    convLock=true;
    const r=convToLeft(right.value);
    if(r===null){
      tip.textContent='编码格式不正确';
      left.value='';
    }else{
      left.value=r;
      tip.textContent='左右任意一栏输入，自动转换';
    }
    convLock=false;
  });
}

function clearConvert(){
  document.getElementById('cLeft').value='';
  document.getElementById('cRight').value='';
  document.getElementById('cTip').textContent='左右任意一栏输入，自动转换';
  document.getElementById('cLeft').focus();
}

function swapConvert(){
  const left=document.getElementById('cLeft');
  const right=document.getElementById('cRight');
  const tmp=left.value;
  left.value=right.value;
  right.value=tmp;
  if(left.value){
    right.value=convToRight(left.value);
  }else{
    left.value=convToLeft(right.value)||'';
  }
}

bindConvertInputs();
renderList();