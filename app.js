// scripts/app.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore, collection, getDocs, query, orderBy, addDoc, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const storage = getStorage(app);
const auth = getAuth(app);

/* ---------- UTIL: format price ---------- */
function formatPrice(n){
  if(!n && n !== 0) return 'Sob consulta';
  return Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
}

/* ---------- CARREGAR IMOVEIS - para index/imoveis ---------- */
export async function carregarTodosImoveis(options = {}) {
  const q = query(collection(db,'imoveis'), orderBy('criadoEm','desc'));
  const snap = await getDocs(q);
  const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  return list;
}

/* ---------- FUNÇÃO ÚNICA para inicializar páginas ---------- */
async function init(){
  // index.html => preenche lista & filtros
  const listaEl = document.getElementById('lista');
  if(listaEl){
    const all = await carregarTodosImoveis();
    // popular cidades no filtro
    const cities = [...new Set(all.map(i=>i.cidade).filter(Boolean))];
    const selCidade = document.getElementById('filterCidade');
    if(selCidade){
      cities.forEach(c => { const o=document.createElement('option'); o.value=c; o.innerText=c; selCidade.appendChild(o); });
    }
    renderList(all, listaEl);
    // filtros
    document.getElementById('filterTipo').addEventListener('change', ()=>applyFilters(all));
    document.getElementById('filterCidade').addEventListener('change', ()=>applyFilters(all));
    document.getElementById('searchMain').addEventListener('input', ()=>applyFilters(all));
  }

  // imoveis.html page
  const grid = document.getElementById('gridList');
  if(grid){
    const all = await carregarTodosImoveis();
    // popular cidades
    const cities = [...new Set(all.map(i=>i.cidade).filter(Boolean))];
    const sel = document.getElementById('cidadeFilter');
    cities.forEach(c=>{ const o=document.createElement('option'); o.value=c; o.innerText=c; sel.appendChild(o)});
    renderList(all, grid, true);
    // pesquisa local
    document.getElementById('busca').addEventListener('input', (e)=>{
      const term = e.target.value.toLowerCase();
      const filtered = all.filter(i => (i.titulo||'').toLowerCase().includes(term) || (i.cidade||'').toLowerCase().includes(term));
      renderList(filtered, grid, true);
    });
    document.getElementById('tipoFilter').addEventListener('change', ()=>{ const t=document.getElementById('tipoFilter').value; const f=all.filter(i=>!t||i.tipo===t); renderList(f,grid,true) });
    document.getElementById('cidadeFilter').addEventListener('change', ()=>{ const c=document.getElementById('cidadeFilter').value; const f=all.filter(i=>!c||i.cidade===c); renderList(f,grid,true) });
  }

  // detalhes.html => carrega um imóvel por id
  const mainImage = document.getElementById('mainImage');
  if(mainImage){
    const params = new URLSearchParams(location.search);
    const id = params.get('id');
    if(!id) return;
    const dref = doc(db,'imoveis',id);
    const snapshot = await getDoc(dref);
    if(!snapshot.exists()){ document.getElementById('pTitle').innerText='Não encontrado'; return; }
    const data = snapshot.data();
    document.getElementById('pTitle').innerText = data.titulo || '';
    document.getElementById('pPrice').innerText = formatPrice(data.preco);
    document.getElementById('pCity').innerText = data.cidade || '';
    document.getElementById('pDesc').innerText = data.descricao || '';
    mainImage.src = data.foto || '';
    const wBtn = document.getElementById('whatsappBtn');
    if(wBtn){
      const phone = data.whatsapp || ''; // se desejar, guarde whatsapp no documento
      const text = encodeURIComponent(`Olá, vi o imóvel "${data.titulo}" e quero mais informações.`);
      wBtn.href = phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/SEU_NUMERO?text=${text}`;
    }
  }

  // add-imovel.html -> adicionar imóvel
  const salvarBtn = document.getElementById('salvar');
  if(salvarBtn){
    // require auth: redirect if not logged
    onAuthStateChanged(auth, user => { if(!user) location.href='login.html' });
    const fotoInput = document.getElementById('foto');
    const preview = document.getElementById('preview');
    fotoInput && fotoInput.addEventListener('change', ()=>{ const f=fotoInput.files[0]; if(f){ preview.src = URL.createObjectURL(f); preview.style.display='block'; }});
    salvarBtn.addEventListener('click', async ()=>{
      const titulo = document.getElementById('titulo').value;
      const tipo = document.getElementById('tipo').value;
      const preco = document.getElementById('preco').value;
      const cidade = document.getElementById('cidade').value;
      const descricao = document.getElementById('descricao').value;
      const foto = fotoInput.files[0];
      const status = document.getElementById('status');
      if(!titulo||!preco||!cidade||!descricao||!foto){ status.innerText='Preencha todos os campos'; return; }
      try{
        status.innerText='Enviando imagem...';
        const path = `imoveis/${Date.now()}-${foto.name}`;
        const sRef = ref(storage,path);
        await uploadBytes(sRef,foto);
        const url = await getDownloadURL(sRef);
        status.innerText='Salvando imóvel...';
        await addDoc(collection(db,'imoveis'),{
          titulo, tipo, preco: Number(preco), cidade, descricao, foto: url, criadoEm: new Date()
        });
        status.innerText='Imóvel salvo com sucesso!';
        setTimeout(()=>location.href='painel.html',900);
      }catch(err){ status.innerText='Erro: '+err.message; console.error(err) }
    });
  }
}

/* ---------- RENDER helper ---------- */
function renderList(list, container, showType=false){
  container.innerHTML = '';
  if(!list || list.length===0){ container.innerHTML = '<p>Nenhum imóvel encontrado.</p>'; return; }
  list.forEach(i=>{
    const card = document.createElement('div'); card.className='card';
    card.onclick = ()=> location.href = `detalhes.html?id=${i.id}`;
    card.innerHTML = `<img src="${i.foto || 'https://via.placeholder.com/600x400'}" alt="">
      <div class="card-body">
        <div class="title">${i.titulo || 'Imóvel'}</div>
        <div class="meta">${i.cidade || ''}${showType && i.tipo ? ' • '+i.tipo : ''}</div>
        <div class="price">${formatPrice(i.preco)}</div>
      </div>`;
    container.appendChild(card);
  });
}

/* ---------- filtros da index ---------- */
function applyFilters(all){
  const tipo = document.getElementById('filterTipo')?.value || '';
  const cidade = document.getElementById('filterCidade')?.value || '';
  const term = document.getElementById('searchMain')?.value.toLowerCase() || '';
  let filtered = all.filter(i => (!tipo || i.tipo===tipo) && (!cidade || i.cidade===cidade));
  if(term) filtered = filtered.filter(i => (i.titulo||'').toLowerCase().includes(term) || (i.cidade||'').toLowerCase().includes(term));
  const listaEl = document.getElementById('lista') || document.getElementById('gridList');
  renderList(filtered, listaEl, true);
}

function resetFilters(){
  if(document.getElementById('filterTipo')) document.getElementById('filterTipo').value='';
  if(document.getElementById('filterCidade')) document.getElementById('filterCidade').value='';
  if(document.getElementById('searchMain')) document.getElementById('searchMain').value='';
  // reload page
  init();
}

/* ---------- inicia tudo ---------- */
init();

/* export para painel.js se necessário */
export { init, carregarTodosImoveis };
