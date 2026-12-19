const translations = {
  pt: {
    controls:['Configurações','Fechar','Idioma','Tema','Escuro','Claro','Sistema','Circuito','Próximo circuito e reinício dos dois pilotos'],
    panel:['Piloto','Acerto','Restaurar padrão','Feedback','Sugerido','Atual','Calcular','Desfazer','Reiniciar'],
    labels:['Asa dianteira','Asa traseira','Barras estabilizadoras','Cambagem','Convergência','Sobresterço','Estabilidade na frenagem','Curvas','Tração','Retas'],
    scores:['???','Ideal','Ótimo','Bom','Ruim +','Ruim −'],
    status:['Pronto.','Insira pelo menos uma avaliação.','Avaliações incompatíveis. Confira os valores.','Acerto encontrado!','combinações restantes','Sessão reiniciada.','Antes','Armazenamento local indisponível.']
  },
  fr: {
    controls:['Paramètres','Fermer','Langue','Thème','Sombre','Clair','Système','Circuit','Circuit suivant et réinitialisation des deux pilotes'],
    panel:['Pilote','Réglages','Charger le préréglage','Avis','Suggéré','Actuel','Calculer','Annuler','Réinitialiser'],
    labels:['Aileron avant','Aileron arrière','Barres antiroulis','Carrossage','Ouverture','Survirage','Stabilité au freinage','Virages','Motricité','Lignes droites'],
    scores:['???','Optimal','Excellent','Bon','Mauvais +','Mauvais −'],
    status:['Prêt.','Saisissez au moins un avis.','Avis incompatibles. Vérifiez les valeurs.','Réglage trouvé !','combinaisons restantes','Session réinitialisée.','Avant','Stockage local indisponible.']
  },
  nl: {
    controls:['Instellingen','Sluiten','Taal','Thema','Donker','Licht','Systeem','Circuit','Volgend circuit en beide coureurs resetten'],
    panel:['Coureur','Afstelling','Preset laden','Feedback','Advies','Huidig','Berekenen','Terug','Reset'],
    labels:['Voorvleugel','Achtervleugel','Stabilisatoren','Wielvlucht','Uitspoor','Overstuur','Remstabiliteit','Bochten','Tractie','Rechte stukken'],
    scores:['???','Optimaal','Uitstekend','Goed','Slecht +','Slecht −'],
    status:['Klaar.','Geef minstens één beoordeling.','Controleer de beoordelingen. Ze zijn tegenstrijdig.','Afstelling gevonden!','combinaties over','Sessie gereset.','Vorige waarde','Lokale opslag niet beschikbaar.']
  },
  pl: {
    controls:['Ustawienia','Zamknij','Język','Motyw','Ciemny','Jasny','Systemowy','Tor','Następny tor i reset obu kierowców'],
    panel:['Kierowca','Ustawienia','Wczytaj zestaw','Oceny','Sugestia','Teraz','Oblicz','Cofnij','Resetuj'],
    labels:['Przednie skrzydło','Tylne skrzydło','Stabilizatory','Pochylenie kół','Rozbieżność','Nadsterowność','Stabilność hamowania','Zakręty','Trakcja','Proste'],
    scores:['???','Idealnie','Świetnie','Dobrze','Źle +','Źle −'],
    status:['Gotowe.','Wprowadź co najmniej jedną ocenę.','Sprzeczne oceny. Sprawdź wartości.','Znaleziono ustawienia!','Pozostałe kombinacje','Sesja zresetowana.','Poprzednio','Pamięć lokalna jest niedostępna.']
  },
  ja: {
    controls:['設定','閉じる','言語','テーマ','ダーク','ライト','システム','サーキット','次のサーキットに進み、両ドライバーの設定をリセット'],
    panel:['ドライバー','セットアップ','プリセットに戻す','評価','推奨','現在','計算','元に戻す','リセット'],
    labels:['フロントウイング','リアウイング','アンチロールバー','キャンバー角','トーアウト','オーバーステア','制動時の安定性','コーナリング','トラクション','ストレート'],
    scores:['???','最適','非常に良い','良い','悪い ＋','悪い −'],
    status:['準備完了','評価を1つ以上入力してください。','評価が矛盾しています。入力内容を確認してください。','最適なセットアップが見つかりました！','残りの組み合わせ','セッションをリセットしました。','変更前','端末に保存できません。']
  },
  it: {
    controls:['Impostazioni','Chiudi','Lingua','Tema','Scuro','Chiaro','Sistema','Circuito','Pista successiva e reset di entrambi i piloti'],
    panel:['Pilota','Assetto','Ripristina preset','Feedback','Suggerito','Attuale','Calcola','Annulla','Reset'],
    labels:[...settings,...handling],
    scores:['???','Ottimale','Grande','Bene','Male +','Male −'],
    status:['Pronto.','Inserisci almeno un giudizio.','Feedback incompatibili. Controlla i giudizi.','Assetto trovato!','combinazioni rimaste','Sessione azzerata.','Prima','Salvataggio locale non disponibile.']
  },
  en: {
    controls:['Settings','Close','Language','Theme','Dark','Light','System','Track','Next track and reset both drivers'],
    panel:['Driver','Setup','Load preset','Feedback','Suggested','Current','Calculate','Undo','Reset'],
    labels:['Front angle','Rear angle','Anti-Roll','Tyre Camber','Toe-Out','Oversteer','Braking','Cornering','Traction','Straights'],
    scores:['Unknown','Optimal','Great','Good','Bad +','Bad -'],
    status:['Ready.','Enter at least one rating.','Inconsistent feedback. Check the ratings.','Setup found!','combinations remaining','Session reset.','Before','Local storage unavailable.']
  },
  ru: {
    controls:['Настройки','Закрыть','Язык','Тема','Тёмная','Светлая','Системная','Трасса','Следующая трасса и сброс обоих пилотов'],
    panel:['Пилот','Настройка','Пресет','Оценки','Расчёт','Текущий','Расчёт','Отмена','Сброс'],
    labels:['Переднее крыло','Заднее крыло','Стабилизатор','Развал','Схождение','Изб. повор.','Уст. при торможении','Повороты','Сцеп. с поверхностью','Прямые участки'],
    scores:['???','Оптимально','Отлично','Хорошо','Плохо +','Плохо −'],
    status:['Готово.','Введите хотя бы одну оценку.','Проверьте оценки.','Настройка найдена!','вариантов осталось','Сеанс сброшен.','Ранее','Хранилище недоступно.']
  },
  es: {
    controls:['Ajustes','Cerrar','Idioma','Tema','Oscuro','Claro','Sistema','Circuito','Siguiente circuito y reinicio de ambos pilotos'],
    panel:['Piloto','Ajustes','Cargar preset','Opinión','Sugerido','Actual','Calcular','Deshacer','Reiniciar'],
    labels:['Alerón delantero','Alerón trasero','Estabilizadoras','Caída','Convergencia','Sobreviraje','Estabilidad de frenado','Paso por curvas','Tracción','Rectas'],
    scores:['???','Óptima','Genial','Buena','Mala +','Mala −'],
    status:['Listo.','Introduce una valoración.','Revisa las valoraciones.','¡Ajuste encontrado!','combinaciones restantes','Sesión reiniciada.','Antes','Almacenamiento no disponible.']
  },
  de: {
    controls:['Einstellungen','Schließen','Sprache','Design','Dunkel','Hell','System','Strecke','Nächste Strecke und beide Fahrer zurücksetzen'],
    panel:['Fahrer','Setup','Vorgabe laden','Feedback','Vorschlag','Aktuell','Berechnen','Zurück','Reset'],
    labels:['Frontflügel','Heckflügel','Stabilisator','Radsturz','Vorspur','Übersteuern','Bremsstabilität','Kurvengeschwindigkeit','Traktion','Geraden'],
    scores:['???','Optimal','Großartig','Gut','Schlecht +','Schlecht −'],
    status:['Bereit.','Gib eine Bewertung ein.','Bewertungen prüfen.','Setup gefunden!','Kombinationen übrig','Sitzung zurückgesetzt.','Vorher','Speichern nicht verfügbar.']
  }
}

const menu = document.querySelector('#settings')
const openOptions = document.querySelector('#options')
const theme = document.querySelector('#theme')
const language = document.querySelector('#language')
const systemTheme = matchMedia('(prefers-color-scheme: light)')
openOptions.onclick = () => menu.showModal()

function updateTheme() {
  const light = theme.value === 'light' || (theme.value === 'system' && systemTheme.matches)
  document.documentElement.classList.toggle('light',light)
  document.querySelector('meta[name="theme-color"]').content = light ? '#edf5f4' : '#101b22'
}

const siteFooter = document.querySelector('.site-footer')
const instructions = siteFooter.firstElementChild
const githubLink = instructions.querySelector('a')
const footerCopy = {
  en:['For ','DETAILED INSTRUCTIONS',', please visit our ','GitHub page','.',siteFooter.lastElementChild.textContent],
  it:['Per le ','istruzioni dettagliate',', visita la nostra ','pagina GitHub','.','Questo sito non è ufficiale e non è affiliato a Formula One Licensing B.V. Tutti i marchi relativi alla F1 appartengono ai rispettivi proprietari.'],
  es:['Para consultar las ','instrucciones detalladas',', visita nuestra ','página de GitHub','.','Este sitio no es oficial ni está afiliado a Formula One Licensing B.V. Todas las marcas relacionadas con la F1 pertenecen a sus respectivos propietarios.'],
  de:['Eine ','ausführliche Anleitung',' findest du auf unserer ','GitHub-Seite','.','Diese inoffizielle Website steht in keiner Verbindung zu Formula One Licensing B.V. Alle Marken im Zusammenhang mit der F1 gehören ihren jeweiligen Eigentümern.'],
  ru:['','Подробные инструкции',' доступны на нашей ','странице GitHub','.','Это неофициальный сайт, не связанный с Formula One Licensing B.V. Все товарные знаки, связанные с F1, принадлежат их владельцам.'],
  pt:['Para ver as ','instruções detalhadas',', visite nossa ','página no GitHub','.','Este site não é oficial e não tem vínculo com a Formula One Licensing B.V. Todas as marcas relacionadas à F1 pertencem aos seus respectivos proprietários.'],
  fr:['Pour consulter les ','instructions détaillées',', rendez-vous sur notre ','page GitHub','.','Ce site non officiel n’est pas affilié à Formula One Licensing B.V. Toutes les marques liées à la F1 appartiennent à leurs propriétaires respectifs.'],
  nl:['Bekijk de ','uitgebreide instructies',' op onze ','GitHub-pagina','.','Deze onofficiële website is niet gelieerd aan Formula One Licensing B.V. Alle handelsmerken met betrekking tot F1 zijn eigendom van hun respectieve eigenaren.'],
  pl:['','Szczegółowe instrukcje',' znajdziesz na naszej ','stronie w serwisie GitHub','.','Ta nieoficjalna strona nie jest powiązana z Formula One Licensing B.V. Wszystkie znaki towarowe związane z F1 należą do ich właścicieli.'],
  ja:['','詳しい使い方','は、','GitHubページ','をご覧ください。','本サイトは非公式であり、Formula One Licensing B.V. とは関係ありません。F1関連の商標は、それぞれの所有者に帰属します。']
}
function updateFooter(locale) {
  const [before,heading,between,link,after,notice] = footerCopy[locale]
  const emphasis = instructions.querySelector('strong')
  emphasis.textContent = heading
  githubLink.textContent = link
  instructions.replaceChildren(before,emphasis,between,githubLink,after)
  siteFooter.lastElementChild.textContent = notice
}

const auxiliaryCopy = {
  en:['Privacy policy','Update ready. Close all app windows and reopen.'],
  it:['Informativa sulla privacy','Aggiornamento pronto. Chiudi tutte le finestre dell’app e riaprila.'],
  de:['Datenschutzerklärung','Update verfügbar. Alle App-Fenster schließen und erneut öffnen.'],
  es:['Política de privacidad','Actualización lista. Cierra todas las ventanas de la app y vuelve a abrirla.'],
  fr:['Politique de confidentialité','Mise à jour prête. Fermez toutes les fenêtres et rouvrez l’application.'],
  pt:['Política de privacidade','Atualização pronta. Feche todas as janelas do app e abra novamente.'],
  nl:['Privacybeleid','Update gereed. Sluit alle appvensters en open de app opnieuw.'],
  pl:['Polityka prywatności','Aktualizacja gotowa. Zamknij wszystkie okna i otwórz aplikację ponownie.'],
  ru:['Политика конфиденциальности','Обновление готово. Закройте все окна и откройте приложение снова.'],
  ja:['プライバシーポリシー','更新の準備ができました。アプリの全ウィンドウを閉じて開き直してください。']
}

function updateLanguage() {
  const [privacy, update] = auxiliaryCopy[language.value] || auxiliaryCopy.en
  document.getElementById('privacy-link').textContent = privacy
  document.getElementById('update-notice').textContent = update
  updateFooter(language.value)
  const {controls,panel,labels,scores,status} = translations[language.value]
  document.documentElement.lang = language.value
  openOptions.setAttribute('aria-label',controls[0])
  menu.querySelector('h2').textContent = controls[0]
  menu.querySelector('button').setAttribute('aria-label',controls[1])
  menu.querySelectorAll('span, #theme option').forEach((el,i)=>el.textContent=controls[i+2])
  presetSelect.setAttribute('aria-label',controls[7])
  localizeCircuits(language.value)
  nextButton.title = controls[8]
  nextButton.setAttribute('aria-label',controls[8])
  document.querySelector('nav').setAttribute('aria-label',panel[0])
  updateDriverNames(language.value,panel[0])
  document.querySelector('#storage-warning').textContent = status[7]
  judgmentOrder.forEach((code,i)=>judgments[code]=scores[i])
  drivers.forEach((driver,i)=>{
    const section = driver.calcBtn.closest('section')
    const headings = section.querySelectorAll('h2')
    headings[0].firstChild.textContent = panel[1]
    driver.presetBtn.textContent = panel[2]
    headings[1].firstChild.textContent = panel[3]
    const legend = section.querySelector('small')
    legend.querySelector('i').nextSibling.textContent = panel[4]
    legend.querySelector('b').nextSibling.textContent = panel[5]
    section.querySelectorAll('footer button').forEach((el,k)=>el.textContent=panel[k+6])
    section.querySelectorAll('.row > .metric > span').forEach((el,k)=>{
      el.textContent = labels[k]
      if (labels[k] === 'Kurvengeschwindigkeit') {
        el.replaceChildren('Kurven',document.createElement('wbr'),'geschwindigkeit')
      }
    })
    driver.feedbackButtons.forEach((button,k)=>{
      button.dataset.label = labels[k+5]
      driver.setJudgment(button,button.dataset.judgment)
    })
    driver.translateMessage = message => {
      if (language.value === 'en') return message
      if (message.startsWith('Please')) return status[1]
      if (message.startsWith('Error')) return status[2]
      if (message.startsWith('Reset')) return status[5]
      if (!message.startsWith('Iteration')) return status[0]
      const count = driver.validCount.toLocaleString(language.value)
      const remaining = ['pl','ja'].includes(language.value) ? status[4]+' '+count : count+' '+status[4]
      const result = driver.validCount === 1 ? status[3] : remaining
      const stint = {fr:'Relais',pl:'Próba',ja:'スティント'}[language.value] || 'Stint'
      return stint+' '+driver.iterationCount+' · '+result
    }
    driver.setMessage(driver.message)
  })
}

function applyPreferences() {
  updateTheme()
  updateLanguage()
  try {
    localStorage.setItem('f1msetup.preferences',JSON.stringify({theme:theme.value,language:language.value}))
  } catch {
    document.querySelector('#storage-warning').hidden = false
  }
}

let preferences
try {
  preferences = JSON.parse(localStorage.getItem('f1msetup.preferences'))
} catch {}
const browserLanguage = navigator.language.split('-')[0]
language.value = [preferences?.language,browserLanguage,'en'].find(key=>Object.hasOwn(translations,key))
theme.value = ['light','dark','system'].includes(preferences?.theme) ? preferences.theme : 'dark'
menu.addEventListener('change',applyPreferences)
systemTheme.addEventListener('change',updateTheme)
applyPreferences()

