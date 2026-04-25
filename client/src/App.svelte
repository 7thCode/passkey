<script>
  import { startRegistration, startAuthentication } from '@simplewebauthn/browser';

  const API = 'http://localhost:3001';

  let username = $state('');
  let loggedInAs = $state(null);
  let message = $state('');
  let messageType = $state(''); // 'success' | 'error'
  let loading = $state(false);

  function notify(text, type = 'success') {
    message = text;
    messageType = type;
  }

  async function register() {
    if (!username.trim()) return notify('ユーザー名を入力してください', 'error');
    loading = true;
    try {
      // 1. サーバーから登録オプションを取得
      const optRes = await fetch(`${API}/register/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username: username.trim() }),
      });
      if (!optRes.ok) throw new Error((await optRes.json()).error);
      const options = await optRes.json();

      // 2. ブラウザの WebAuthn API を呼び出す（パスキー作成）
      const attResp = await startRegistration({ optionsJSON: options });

      // 3. 認証器のレスポンスをサーバーに送って検証
      const verRes = await fetch(`${API}/register/finish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(attResp),
      });
      if (!verRes.ok) throw new Error((await verRes.json()).error);

      notify(`✓ 登録完了: ${username.trim()}`);
    } catch (e) {
      notify(e.message || '登録に失敗しました', 'error');
    } finally {
      loading = false;
    }
  }

  async function login() {
    if (!username.trim()) return notify('ユーザー名を入力してください', 'error');
    loading = true;
    try {
      // 1. サーバーから認証オプションを取得
      const optRes = await fetch(`${API}/login/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username: username.trim() }),
      });
      if (!optRes.ok) throw new Error((await optRes.json()).error);
      const options = await optRes.json();

      // 2. ブラウザの WebAuthn API を呼び出す（パスキー認証）
      const authResp = await startAuthentication({ optionsJSON: options });

      // 3. 認証器のレスポンスをサーバーに送って検証
      const verRes = await fetch(`${API}/login/finish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(authResp),
      });
      if (!verRes.ok) throw new Error((await verRes.json()).error);
      const result = await verRes.json();

      loggedInAs = result.username;
      notify(`✓ ログイン成功: ${result.username}`);
    } catch (e) {
      notify(e.message || '認証に失敗しました', 'error');
    } finally {
      loading = false;
    }
  }

  async function logout() {
    await fetch(`${API}/logout`, { method: 'POST', credentials: 'include' });
    loggedInAs = null;
    username = '';
    notify('ログアウトしました');
  }
</script>

<main>
  <h1>🔑 Passkey Demo</h1>
  <p class="subtitle">WebAuthn / パスキー 登録・認証サンプル</p>

  {#if message}
    <div class="alert {messageType}">{message}</div>
  {/if}

  {#if loggedInAs}
    <div class="card">
      <h2>ようこそ、{loggedInAs} さん</h2>
      <p>パスキー認証に成功しました。</p>
      <button onclick={logout} class="btn secondary">ログアウト</button>
    </div>
  {:else}
    <div class="card">
      <label for="username">ユーザー名</label>
      <input
        id="username"
        type="text"
        placeholder="例: alice"
        bind:value={username}
        disabled={loading}
      />

      <div class="actions">
        <button onclick={register} class="btn primary" disabled={loading}>
          {loading ? '処理中...' : '📝 パスキー登録'}
        </button>
        <button onclick={login} class="btn secondary" disabled={loading}>
          {loading ? '処理中...' : '🔓 パスキーでログイン'}
        </button>
      </div>
    </div>

    <div class="flow">
      <h3>フロー</h3>
      <div class="steps">
        <div class="step">
          <span class="num">1</span>
          <p><strong>登録</strong>: サーバーがチャレンジを発行 → ブラウザが認証器（Touch ID など）でキーペアを生成 → 公開鍵をサーバーに保存</p>
        </div>
        <div class="step">
          <span class="num">2</span>
          <p><strong>認証</strong>: サーバーがチャレンジを発行 → 認証器が秘密鍵で署名 → サーバーが公開鍵で検証</p>
        </div>
      </div>
    </div>
  {/if}
</main>

<style>
  :global(*, *::before, *::after) { box-sizing: border-box; margin: 0; padding: 0; }
  :global(body) {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    background: #0f172a;
    color: #e2e8f0;
    min-height: 100vh;
    display: flex;
    justify-content: center;
    padding: 2rem 1rem;
  }

  main {
    width: 100%;
    max-width: 480px;
  }

  h1 {
    font-size: 2rem;
    font-weight: 700;
    margin-bottom: 0.25rem;
  }

  .subtitle {
    color: #94a3b8;
    margin-bottom: 1.5rem;
    font-size: 0.9rem;
  }

  .alert {
    padding: 0.75rem 1rem;
    border-radius: 8px;
    margin-bottom: 1rem;
    font-size: 0.9rem;
  }
  .alert.success { background: #064e3b; color: #6ee7b7; border: 1px solid #065f46; }
  .alert.error   { background: #4c0519; color: #fda4af; border: 1px solid #9f1239; }

  .card {
    background: #1e293b;
    border: 1px solid #334155;
    border-radius: 12px;
    padding: 1.5rem;
    margin-bottom: 1.5rem;
  }

  h2 { font-size: 1.25rem; margin-bottom: 0.5rem; }

  label {
    display: block;
    font-size: 0.85rem;
    color: #94a3b8;
    margin-bottom: 0.4rem;
  }

  input {
    width: 100%;
    padding: 0.65rem 0.9rem;
    background: #0f172a;
    border: 1px solid #334155;
    border-radius: 8px;
    color: #e2e8f0;
    font-size: 1rem;
    margin-bottom: 1rem;
  }
  input:focus { outline: 2px solid #6366f1; border-color: transparent; }
  input:disabled { opacity: 0.5; }

  .actions { display: flex; gap: 0.75rem; flex-wrap: wrap; }

  .btn {
    flex: 1;
    min-width: 120px;
    padding: 0.65rem 1rem;
    border: none;
    border-radius: 8px;
    font-size: 0.95rem;
    font-weight: 600;
    cursor: pointer;
    transition: opacity 0.15s;
  }
  .btn:disabled { opacity: 0.5; cursor: not-allowed; }
  .btn.primary   { background: #6366f1; color: #fff; }
  .btn.secondary { background: #334155; color: #e2e8f0; }
  .btn:not(:disabled):hover { opacity: 0.85; }

  .flow {
    background: #1e293b;
    border: 1px solid #334155;
    border-radius: 12px;
    padding: 1.25rem;
  }
  .flow h3 { font-size: 0.85rem; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 1rem; }

  .steps { display: flex; flex-direction: column; gap: 0.75rem; }
  .step { display: flex; gap: 0.75rem; align-items: flex-start; }
  .num {
    min-width: 1.5rem;
    height: 1.5rem;
    background: #6366f1;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.75rem;
    font-weight: 700;
  }
  .step p { font-size: 0.85rem; color: #94a3b8; line-height: 1.5; }
  .step p strong { color: #e2e8f0; }
</style>
