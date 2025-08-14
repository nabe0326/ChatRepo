// 認証クッキーをクリアするスクリプト
// ブラウザのコンソールで実行してください

// 1. すべてのSupabase関連クッキーを削除
document.cookie.split(";").forEach(function(c) { 
  const cookie = c.trim();
  if (cookie.startsWith('sb-')) {
    const eqPos = cookie.indexOf("=");
    const name = eqPos > -1 ? cookie.substr(0, eqPos) : cookie;
    document.cookie = name + "=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/";
    console.log('Cleared cookie:', name);
  }
});

// 2. ローカルストレージもクリア
Object.keys(localStorage).forEach(key => {
  if (key.startsWith('sb-')) {
    localStorage.removeItem(key);
    console.log('Cleared localStorage:', key);
  }
});

// 3. セッションストレージもクリア
Object.keys(sessionStorage).forEach(key => {
  if (key.startsWith('sb-')) {
    sessionStorage.removeItem(key);
    console.log('Cleared sessionStorage:', key);
  }
});

console.log('認証データがクリアされました。ページを再読み込みして再ログインしてください。');