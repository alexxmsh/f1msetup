const nameStrings = {
  pt: ['Renomear','Cancelar','Salvar','Restaurar nomes dos pilotos','Mantenha pressionado para renomear'],
  fr: ['Renommer','Annuler','Enregistrer','Réinitialiser les noms des pilotes','Maintenez pour renommer'],
  nl: ['Naam wijzigen','Annuleren','Opslaan','Namen van coureurs herstellen','Houd ingedrukt om de naam te wijzigen'],
  pl: ['Zmień nazwę','Anuluj','Zapisz','Przywróć nazwy kierowców','Przytrzymaj, aby zmienić nazwę'],
  ja: ['名前の変更','キャンセル','保存','ドライバー名を初期化','長押しで名前を変更'],
  it: ['Rinomina','Annulla','Salva','Ripristina nomi piloti','Tieni premuto per rinominare'],
  en: ['Rename','Cancel','Save','Reset driver names','Press and hold to rename'],
  de: ['Umbenennen','Abbrechen','Speichern','Fahrernamen zurücksetzen','Zum Umbenennen gedrückt halten'],
  es: ['Renombrar','Cancelar','Guardar','Restablecer nombres','Mantén pulsado para cambiar el nombre'],
  ru: ['Переименовать','Отмена','Сохранить','Сбросить имена пилотов','Удерживайте, чтобы переименовать']
}
const renameDialog = document.querySelector('#rename')
const driverInput = document.querySelector('#driver-name')
const resetNames = document.querySelector('#reset-names')
const nameKey = 'f1msetup.names.v1'
let names = ['', '']
let editingDriver = 0
try {
  const saved = JSON.parse(localStorage.getItem(nameKey))
  if (Array.isArray(saved) && saved.length === 2 && saved.every(n=>typeof n === 'string')) names = saved
} catch {}

function updateDriverNames(locale, label) {
  const [,,,reset,hint] = nameStrings[locale]
  resetNames.textContent = reset
  resetNames.disabled = !names.some(Boolean)
  drivers.forEach((driver,index)=>{
    const section = driver.calcBtn.closest('section')
    const name = names[index] || label+' '+(index+1)
    section.setAttribute('aria-label',name)
    for (const target of [tabs[index],section.querySelector('h1')]) {
      target.textContent = name
      target.title = name+' · '+hint+' (F2)'
    }
  })
}

function commitNames() {
  updateDriverNames(language.value,translations[language.value].panel[0])
  try {
    localStorage.setItem(nameKey,JSON.stringify(names))
  } catch {
    document.querySelector('#storage-warning').hidden = false
  }
}

function editName(index) {
  editingDriver = index
  const fallback = translations[language.value].panel[0]+' '+(index+1)
  const [title,cancel,save] = nameStrings[language.value]
  document.querySelector('#rename-title').textContent = title+' · '+fallback
  document.querySelector('#cancel-name').textContent = cancel
  document.querySelector('#save-name').textContent = save
  driverInput.value = names[index]
  driverInput.placeholder = fallback
  renameDialog.showModal()
  driverInput.select()
}

renameDialog.querySelector('form').onsubmit = event=>{
  event.preventDefault()
  if (closingDialogs.has(renameDialog)) return
  names[editingDriver] = driverInput.value.trim()
  commitNames()
  dismissDialog(renameDialog)
}
document.querySelector('#cancel-name').onclick = ()=>dismissDialog(renameDialog)
renameDialog.addEventListener('cancel',event=>{
  event.preventDefault()
  dismissDialog(renameDialog)
})
resetNames.onclick = ()=>{
  names = ['', '']
  commitNames()
}

drivers.forEach((driver,index)=>{
  const heading = driver.calcBtn.closest('section').querySelector('h1')
  heading.tabIndex = 0
  for (const target of [tabs[index],heading]) {
    let timer
    let held = false
    function cancelHold() {
      clearTimeout(timer)
      target.classList.remove('holding')
    }
    target.addEventListener('pointerdown',event=>{
      if (!event.isPrimary || event.button !== 0) return
      held = false
      cancelHold()
      target.classList.add('holding')
      timer = setTimeout(()=>{
        cancelHold()
        held = true
        editName(index)
      },900)
    })
    for (const type of ['pointerup','pointercancel','pointerleave','blur']) {
      target.addEventListener(type,cancelHold)
    }
    target.oncontextmenu = event=>event.preventDefault()
    target.addEventListener('click',event=>{
      if (held && event.detail) event.stopImmediatePropagation()
      held = false
    },true)
    target.addEventListener('keydown',event=>{
      if (event.key === 'F2' || (target === heading && event.key === 'Enter')) {
        event.preventDefault()
        editName(index)
      }
    })
  }
})

