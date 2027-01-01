// @genflick-pure
import type { KitLocale } from "./contract";

// Only the chosen language travels in the standalone document. These same
// failures can also be shown by the editor or a public preview before launch.
type Copy = {
  invalid: string; large: string; load: string; stopped: string;
  progress: string; note: string; download: string; choose: string;
  restore: string; rejected: string; close: string; copy: string;
};

const copy: Record<KitLocale, Copy> = {
  en: {
    invalid: "Some game files or settings are missing or invalid. Check the saved version and rebuild.",
    large: "The game is too large for one file. Use smaller artwork or sounds and rebuild.",
    load: "Couldn’t verify all game files. Check your connection and reload the page.",
    stopped: "The game stopped. Reopen it to try again. If you edited the game, check the last change.",
    progress: "Local saves", note: "Saves last until you close this game. Keep a copy before restoring. Restoring replaces these saves and restarts the game.",
    download: "Download saves", choose: "Choose a save file", restore: "Replace saves and restart",
    rejected: "This save file doesn’t work with this game. Your saves are unchanged.", close: "Close", copy: "Select and copy your saves",
  },
  de: {
    invalid: "Spieldateien oder Einstellungen fehlen oder sind ungültig. Prüfe die gespeicherte Version und erstelle das Spiel erneut.",
    large: "Das Spiel ist zu groß für eine einzelne Datei. Verkleinere Bilder oder Töne und erstelle das Spiel erneut.",
    load: "Nicht alle Spieldateien konnten überprüft werden. Prüfe die Verbindung und lade die Seite neu.",
    stopped: "Das Spiel wurde angehalten. Öffne es erneut. Falls du es bearbeitet hast, prüfe die letzte Änderung.",
    progress: "Lokale Spielstände", note: "Die Spielstände bleiben bis zum Schließen erhalten. Sichere eine Kopie. Die Wiederherstellung ersetzt sie und startet das Spiel neu.",
    download: "Spielstände herunterladen", choose: "Spielstanddatei auswählen", restore: "Spielstände ersetzen und neu starten",
    rejected: "Diese Datei passt nicht zum Spiel. Deine Spielstände bleiben erhalten.", close: "Schließen", copy: "Spielstände auswählen und kopieren",
  },
  es: {
    invalid: "Faltan archivos o ajustes del juego o no son válidos. Revisa la versión guardada y vuelve a generar el juego.",
    large: "El juego es demasiado grande para un solo archivo. Usa imágenes o sonidos más pequeños y vuelve a generarlo.",
    load: "No se pudieron verificar todos los archivos. Comprueba la conexión y vuelve a cargar la página.",
    stopped: "El juego se detuvo. Vuelve a abrirlo. Si lo editaste, revisa el último cambio.",
    progress: "Partidas locales", note: "Las partidas duran hasta que cierres el juego. Guarda una copia antes de restaurarlas. La restauración las sustituye y reinicia el juego.",
    download: "Descargar partidas", choose: "Elegir archivo de partidas", restore: "Sustituir partidas y reiniciar",
    rejected: "Este archivo no sirve para este juego. Tus partidas siguen intactas.", close: "Cerrar", copy: "Seleccionar y copiar partidas",
  },
  fr: {
    invalid: "Des fichiers ou réglages du jeu manquent ou sont incorrects. Vérifiez la version enregistrée et recréez le jeu.",
    large: "Le jeu est trop volumineux pour un seul fichier. Réduisez la taille des images ou des sons et recréez le jeu.",
    load: "Impossible de vérifier tous les fichiers du jeu. Vérifiez votre connexion et rechargez la page.",
    stopped: "Le jeu s’est arrêté. Rouvrez-le pour réessayer. Si vous l’avez modifié, vérifiez le dernier changement.",
    progress: "Sauvegardes locales", note: "Les sauvegardes sont conservées jusqu’à la fermeture du jeu. Gardez une copie. La restauration les remplace et relance le jeu.",
    download: "Télécharger les sauvegardes", choose: "Choisir un fichier de sauvegarde", restore: "Remplacer les sauvegardes et relancer",
    rejected: "Ce fichier ne convient pas à ce jeu. Vos sauvegardes sont intactes.", close: "Fermer", copy: "Sélectionner et copier les sauvegardes",
  },
  it: {
    invalid: "Alcuni file o impostazioni del gioco mancano o non sono validi. Controlla la versione salvata e ricrea il gioco.",
    large: "Il gioco è troppo grande per un solo file. Usa immagini o suoni più piccoli e ricrealo.",
    load: "Non è stato possibile verificare tutti i file del gioco. Controlla la connessione e ricarica la pagina.",
    stopped: "Il gioco si è interrotto. Riaprilo per riprovare. Se lo hai modificato, verifica l’ultima modifica.",
    progress: "Salvataggi locali", note: "I salvataggi durano finché il gioco resta aperto. Conservane una copia. Il ripristino li sostituisce e riavvia il gioco.",
    download: "Scarica salvataggi", choose: "Scegli un file di salvataggio", restore: "Sostituisci e riavvia",
    rejected: "Il file non è compatibile con il gioco. I salvataggi sono intatti.", close: "Chiudi", copy: "Seleziona e copia i salvataggi",
  },
  "pt-BR": {
    invalid: "Há arquivos ou configurações ausentes ou inválidos. Confira a versão salva e gere o jogo novamente.",
    large: "O jogo é grande demais para um só arquivo. Use imagens ou sons menores e gere o jogo novamente.",
    load: "Não foi possível verificar todos os arquivos do jogo. Confira a conexão e recarregue a página.",
    stopped: "O jogo parou. Abra de novo para tentar mais uma vez. Se fez alguma edição, confira a última alteração.",
    progress: "Partidas locais", note: "As partidas ficam salvas até você fechar o jogo. Guarde uma cópia. A restauração substitui as partidas e reinicia o jogo.",
    download: "Baixar partidas", choose: "Selecionar arquivo de partidas", restore: "Substituir partidas e reiniciar",
    rejected: "Este arquivo não é compatível com o jogo. Suas partidas continuam intactas.", close: "Fechar", copy: "Selecionar e copiar partidas",
  },
  nl: {
    invalid: "Er ontbreken spelbestanden of instellingen, of ze zijn ongeldig. Controleer de opgeslagen versie en bouw het spel opnieuw.",
    large: "Het spel is te groot voor één bestand. Gebruik kleinere afbeeldingen of geluiden en bouw het opnieuw.",
    load: "Niet alle spelbestanden konden worden geverifieerd. Controleer de verbinding en herlaad de pagina.",
    stopped: "Het spel is gestopt. Open het opnieuw. Heb je het spel bewerkt? Controleer dan de laatste wijziging.",
    progress: "Lokale spelstanden", note: "Spelstanden blijven bewaard totdat je het spel sluit. Bewaar een kopie. Bij herstel worden ze vervangen en start het spel opnieuw.",
    download: "Spelstanden downloaden", choose: "Bestand met spelstanden kiezen", restore: "Spelstanden vervangen en opnieuw starten",
    rejected: "Dit bestand past niet bij het spel. Je spelstanden zijn ongewijzigd.", close: "Sluiten", copy: "Spelstanden selecteren en kopiëren",
  },
  pl: {
    invalid: "Brakuje plików lub ustawień gry albo są one nieprawidłowe. Sprawdź zapisaną wersję i ponownie zbuduj grę.",
    large: "Gra jest za duża na jeden plik. Użyj mniejszych grafik lub dźwięków i ponownie zbuduj grę.",
    load: "Nie udało się zweryfikować wszystkich plików gry. Sprawdź połączenie i odśwież stronę.",
    stopped: "Gra została zatrzymana. Otwórz ją ponownie. Jeśli gra była edytowana, sprawdź ostatnią zmianę.",
    progress: "Zapisy lokalne", note: "Zapisy są dostępne do zamknięcia gry. Zachowaj kopię. Przywrócenie zastąpi zapisy i uruchomi grę ponownie.",
    download: "Pobierz zapisy", choose: "Wybierz plik zapisów", restore: "Zastąp zapisy i uruchom ponownie",
    rejected: "Ten plik nie pasuje do gry. Zapisy pozostały bez zmian.", close: "Zamknij", copy: "Zaznacz i skopiuj zapisy",
  },
  tr: {
    invalid: "Bazı oyun dosyaları veya ayarları eksik ya da geçersiz. Kayıtlı sürümü kontrol edip oyunu yeniden oluşturun.",
    large: "Oyun tek dosya için çok büyük. Daha küçük görseller veya sesler kullanıp oyunu yeniden oluşturun.",
    load: "Bazı oyun dosyaları doğrulanamadı. Bağlantınızı kontrol edip sayfayı yenileyin.",
    stopped: "Oyun durdu. Tekrar denemek için yeniden açın. Oyunu düzenlediyseniz son değişikliği kontrol edin.",
    progress: "Yerel kayıtlar", note: "Kayıtlar oyunu kapatana kadar saklanır. Önce bir kopyasını alın. Geri yükleme, kayıtları değiştirir ve oyunu yeniden başlatır.",
    download: "Kayıtları indir", choose: "Bir kayıt dosyası seç", restore: "Kayıtları değiştir ve yeniden başlat",
    rejected: "Bu dosya oyunla uyumlu değil. Kayıtlarınız değişmedi.", close: "Kapat", copy: "Kayıtları seç ve kopyala",
  },
  ar: {
    invalid: "بعض ملفات اللعبة أو إعداداتها مفقودة أو غير صالحة. راجع النسخة المحفوظة وأعد بناء اللعبة.",
    large: "حجم اللعبة أكبر من سعة ملف واحد. استخدم صورًا أو أصواتًا أصغر ثم أعد بناء اللعبة.",
    load: "تعذّر التحقق من جميع ملفات اللعبة. تحقّق من اتصالك وأعد تحميل الصفحة.",
    stopped: "توقفت اللعبة. افتحها مجددًا للمحاولة. إذا عدّلت اللعبة، فراجع آخر تغيير.",
    progress: "الحفظ المحلي", note: "يبقى تقدّمك محفوظًا حتى تغلق اللعبة. احتفظ بنسخة منه. تستبدل الاستعادة بيانات الحفظ وتعيد تشغيل اللعبة.",
    download: "تنزيل بيانات الحفظ", choose: "اختيار ملف الحفظ", restore: "استبدال البيانات وإعادة التشغيل",
    rejected: "ملف الحفظ لا يناسب هذه اللعبة. بقيت بياناتك كما هي.", close: "إغلاق", copy: "تحديد بيانات الحفظ ونسخها",
  },
  id: {
    invalid: "Sebagian berkas atau pengaturan gim hilang atau tidak valid. Periksa versi tersimpan dan buat ulang gim.",
    large: "Gim terlalu besar untuk satu berkas. Gunakan gambar atau suara yang lebih kecil dan buat ulang gim.",
    load: "Sebagian berkas gim gagal diverifikasi. Periksa koneksi dan muat ulang halaman.",
    stopped: "Gim berhenti. Buka kembali untuk mencoba lagi. Jika gim disunting, periksa perubahan terakhir.",
    progress: "Progres lokal", note: "Progres tersimpan hingga gim ditutup. Simpan salinannya. Pemulihan akan mengganti progres dan memulai ulang gim.",
    download: "Unduh progres", choose: "Pilih berkas progres", restore: "Ganti progres dan mulai ulang",
    rejected: "Berkas tidak cocok dengan gim ini. Progres Anda tetap utuh.", close: "Tutup", copy: "Pilih dan salin progres",
  },
  ja: {
    invalid: "ゲームのファイルや設定に不足または誤りがあります。保存したバージョンを確認して再ビルドしてください。",
    large: "ゲームのサイズが大きすぎて 1 ファイルに収まりません。画像や音声を小さくして再ビルドしてください。",
    load: "一部のゲームファイルを確認できませんでした。接続を確認してページを再読み込みしてください。",
    stopped: "ゲームが停止しました。開き直してください。編集した場合は最後の変更を確認してください。",
    progress: "ローカルセーブ", note: "ゲームを閉じるとセーブデータは消えます。先にコピーを保存してください。復元するとデータが置き換わり、ゲームが再起動します。",
    download: "セーブデータをダウンロード", choose: "セーブファイルを選択", restore: "置き換えて再起動",
    rejected: "このゲームでは使えないファイルです。セーブデータは変更されていません。", close: "閉じる", copy: "セーブデータを選択してコピー",
  },
  ko: {
    invalid: "게임 파일이나 설정이 누락되었거나 올바르지 않습니다. 저장한 버전을 확인하고 다시 빌드하세요.",
    large: "게임을 파일 하나에 담기에는 너무 큽니다. 이미지나 소리 파일의 크기를 줄여 다시 빌드하세요.",
    load: "일부 게임 파일을 확인할 수 없습니다. 연결을 확인하고 페이지를 새로고침하세요.",
    stopped: "게임이 중지되었습니다. 다시 열어 보세요. 게임을 편집했다면 마지막 변경 사항을 확인하세요.",
    progress: "로컬 저장", note: "게임을 닫으면 저장 데이터가 사라집니다. 먼저 사본을 보관하세요. 복원하면 저장 데이터를 교체하고 게임을 다시 시작합니다.",
    download: "저장 데이터 다운로드", choose: "저장 파일 선택", restore: "교체 후 다시 시작",
    rejected: "이 게임에 맞지 않는 파일입니다. 저장 데이터는 그대로 유지됩니다.", close: "닫기", copy: "저장 데이터 선택 및 복사",
  },
  th: {
    invalid: "ไฟล์หรือการตั้งค่าบางอย่างขาดหายหรือไม่ถูกต้อง ตรวจสอบเวอร์ชันที่บันทึกแล้วสร้างเกมใหม่",
    large: "เกมมีขนาดใหญ่เกินกว่าจะรวมเป็นไฟล์เดียว ลดขนาดภาพหรือเสียงแล้วสร้างเกมใหม่",
    load: "ตรวจสอบไฟล์เกมได้ไม่ครบ โปรดตรวจสอบการเชื่อมต่อแล้วโหลดหน้าใหม่",
    stopped: "เกมหยุดทำงาน เปิดเกมอีกครั้ง หากแก้ไขเกมไว้ ให้ตรวจสอบการเปลี่ยนแปลงล่าสุด",
    progress: "บันทึกในเครื่อง", note: "ข้อมูลจะอยู่จนกว่าจะปิดเกม โปรดเก็บสำเนาไว้ก่อน การกู้คืนจะแทนที่ข้อมูลและเริ่มเกมใหม่",
    download: "ดาวน์โหลดข้อมูล", choose: "เลือกไฟล์บันทึก", restore: "แทนที่ข้อมูลแล้วเริ่มเกมใหม่",
    rejected: "ใช้ไฟล์นี้กับเกมนี้ไม่ได้ ข้อมูลเดิมยังคงอยู่", close: "ปิด", copy: "เลือกและคัดลอกข้อมูลบันทึก",
  },
  vi: {
    invalid: "Một số tệp hoặc cài đặt trò chơi bị thiếu hay không hợp lệ. Kiểm tra phiên bản đã lưu và tạo lại trò chơi.",
    large: "Trò chơi quá lớn để lưu trong một tệp. Hãy dùng hình ảnh hoặc âm thanh nhỏ hơn rồi tạo lại.",
    load: "Không thể xác minh tất cả tệp trò chơi. Kiểm tra kết nối và tải lại trang.",
    stopped: "Trò chơi đã dừng. Hãy mở lại để thử tiếp. Nếu bạn đã chỉnh sửa, hãy kiểm tra thay đổi gần nhất.",
    progress: "Bản lưu cục bộ", note: "Bản lưu sẽ mất khi đóng trò chơi. Hãy giữ một bản sao. Khôi phục sẽ thay thế bản lưu và khởi động lại trò chơi.",
    download: "Tải bản lưu", choose: "Chọn tệp lưu", restore: "Thay thế và khởi động lại",
    rejected: "Tệp này không phù hợp với trò chơi. Bản lưu của bạn vẫn nguyên vẹn.", close: "Đóng", copy: "Chọn và sao chép bản lưu",
  },
  "zh-TW": {
    invalid: "部分遊戲檔案或設定遺失或無效。請檢查已儲存的版本後重新建置。",
    large: "遊戲太大，無法存成單一檔案。請縮小圖片或音效檔後重新建置。",
    load: "無法驗證所有遊戲檔案。請檢查連線後重新載入頁面。",
    stopped: "遊戲已停止。請重新開啟遊戲。若曾編輯遊戲，請檢查上次的變更。",
    progress: "本機存檔", note: "遊戲關閉後存檔就會消失。請先保留備份。還原會取代本機存檔並重新啟動遊戲。",
    download: "下載存檔", choose: "選擇存檔", restore: "取代存檔並重新啟動",
    rejected: "這個檔案不適用於本遊戲。原本的存檔仍然保留。", close: "關閉", copy: "選取並複製存檔",
  },
};

export function runtimeCopy(locale: KitLocale): Copy {
  return copy[locale];
}
