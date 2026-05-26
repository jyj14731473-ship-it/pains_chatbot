(function initializePainsChatbot() {
  const ROOT_ID = 'pains-chatbot-root';
  const STYLE_ID = 'pains-chatbot-style';
  const IDENTITY_STORAGE_KEY = 'pains-chatbot-identity';
  const script = document.currentScript;
  const endpoint =
    script?.dataset.endpoint ||
    new URL('/api/chat', script?.src || window.location.href).toString();

  if (document.getElementById(ROOT_ID)) {
    return;
  }

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) {
      return;
    }

    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .pains-chatbot {
        position: fixed;
        right: 20px;
        bottom: 20px;
        z-index: 2147483000;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        color: #18222d;
      }

      .pains-chatbot * {
        box-sizing: border-box;
        letter-spacing: 0;
      }

      .pains-chatbot button,
      .pains-chatbot input,
      .pains-chatbot textarea {
        font: inherit;
      }

      .pains-chatbot__launcher {
        width: 60px;
        height: 60px;
        border: 0;
        border-radius: 50%;
        background: #8b1e3f;
        color: #fff;
        cursor: pointer;
        font-size: 13px;
        font-weight: 800;
        box-shadow: 0 16px 32px rgba(24, 34, 45, 0.28);
      }

      .pains-chatbot__panel {
        position: absolute;
        right: 0;
        bottom: 76px;
        width: min(392px, calc(100vw - 32px));
        height: min(660px, calc(100vh - 112px));
        display: none;
        grid-template-rows: auto auto auto 1fr auto;
        overflow: hidden;
        border: 1px solid rgba(24, 34, 45, 0.14);
        border-radius: 8px;
        background: #ffffff;
        box-shadow: 0 24px 56px rgba(24, 34, 45, 0.26);
      }

      .pains-chatbot--open .pains-chatbot__panel {
        display: grid;
      }

      .pains-chatbot__header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        min-height: 58px;
        padding: 12px 14px;
        background: #8b1e3f;
        color: #fff;
      }

      .pains-chatbot__brand {
        display: grid;
        gap: 2px;
        min-width: 0;
      }

      .pains-chatbot__title {
        margin: 0;
        font-size: 15px;
        font-weight: 800;
      }

      .pains-chatbot__status {
        min-height: 17px;
        font-size: 11px;
        font-weight: 700;
        color: rgba(255, 255, 255, 0.78);
      }

      .pains-chatbot__close {
        width: 34px;
        height: 34px;
        flex: 0 0 auto;
        border: 0;
        border-radius: 6px;
        background: rgba(255, 255, 255, 0.14);
        color: #fff;
        cursor: pointer;
        font-size: 25px;
        line-height: 1;
      }

      .pains-chatbot__identity {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
        padding: 12px;
        border-bottom: 1px solid rgba(24, 34, 45, 0.1);
        background: #f6f7f8;
      }

      .pains-chatbot__field,
      .pains-chatbot__textarea {
        width: 100%;
        border: 1px solid rgba(24, 34, 45, 0.18);
        border-radius: 6px;
        background: #fff;
        color: #18222d;
        outline: none;
      }

      .pains-chatbot__field {
        height: 38px;
        padding: 0 10px;
        font-size: 14px;
      }

      .pains-chatbot__field:focus,
      .pains-chatbot__textarea:focus {
        border-color: #1d6f7a;
        box-shadow: 0 0 0 3px rgba(29, 111, 122, 0.13);
      }

      .pains-chatbot__tabs {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 6px;
        padding: 10px 12px;
        border-bottom: 1px solid rgba(24, 34, 45, 0.1);
        background: #fff;
      }

      .pains-chatbot__tab {
        height: 34px;
        border: 1px solid transparent;
        border-radius: 6px;
        background: #eef1f4;
        color: #344252;
        cursor: pointer;
        font-size: 13px;
        font-weight: 800;
      }

      .pains-chatbot__tab--active {
        border-color: rgba(139, 30, 63, 0.2);
        background: #8b1e3f;
        color: #fff;
      }

      .pains-chatbot__workspace {
        overflow-y: auto;
        background: #fafafa;
      }

      .pains-chatbot__pane {
        display: none;
        min-height: 100%;
        padding: 12px;
      }

      .pains-chatbot__pane--active {
        display: block;
      }

      .pains-chatbot__actions {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }

      .pains-chatbot__action {
        min-height: 64px;
        padding: 10px;
        border: 1px solid rgba(24, 34, 45, 0.12);
        border-radius: 8px;
        background: #fff;
        color: #18222d;
        cursor: pointer;
        text-align: left;
        box-shadow: 0 4px 14px rgba(24, 34, 45, 0.05);
      }

      .pains-chatbot__action-label {
        display: block;
        font-size: 14px;
        font-weight: 800;
      }

      .pains-chatbot__action-meta {
        display: block;
        margin-top: 4px;
        color: #657384;
        font-size: 12px;
        line-height: 1.35;
      }

      .pains-chatbot__messages {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }

      .pains-chatbot__message {
        max-width: 90%;
        padding: 10px 12px;
        border-radius: 8px;
        font-size: 14px;
        line-height: 1.48;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }

      .pains-chatbot__message--assistant {
        align-self: flex-start;
        background: #eef1f4;
      }

      .pains-chatbot__message--user {
        align-self: flex-end;
        background: #8b1e3f;
        color: #fff;
      }

      .pains-chatbot__composer {
        display: grid;
        grid-template-columns: 1fr 44px;
        gap: 8px;
        padding: 12px;
        border-top: 1px solid rgba(24, 34, 45, 0.1);
        background: #fff;
      }

      .pains-chatbot__textarea {
        min-height: 44px;
        max-height: 94px;
        resize: none;
        padding: 11px 12px;
        font-size: 14px;
        line-height: 1.45;
      }

      .pains-chatbot__send {
        width: 44px;
        height: 44px;
        border: 0;
        border-radius: 6px;
        background: #243849;
        color: #fff;
        cursor: pointer;
        font-size: 18px;
        font-weight: 800;
      }

      .pains-chatbot button:disabled,
      .pains-chatbot input:disabled,
      .pains-chatbot textarea:disabled {
        cursor: not-allowed;
        opacity: 0.62;
      }

      @media (max-width: 520px) {
        .pains-chatbot {
          right: 12px;
          bottom: 12px;
          width: min(calc(100vw - 24px), 366px);
        }

        .pains-chatbot__launcher {
          position: absolute;
          right: 0;
          bottom: 0;
        }

        .pains-chatbot__panel {
          left: 0;
          right: 0;
          bottom: 72px;
          width: 100%;
          height: min(660px, calc(100vh - 96px));
        }

        .pains-chatbot__actions {
          grid-template-columns: 1fr;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function createElement(tagName, className, text) {
    const element = document.createElement(tagName);

    if (className) {
      element.className = className;
    }

    if (text) {
      element.textContent = text;
    }

    return element;
  }

  function loadIdentity() {
    try {
      return JSON.parse(localStorage.getItem(IDENTITY_STORAGE_KEY) || '{}');
    } catch (error) {
      return {};
    }
  }

  function saveIdentity(identity) {
    localStorage.setItem(IDENTITY_STORAGE_KEY, JSON.stringify(identity));
  }

  function appendMessage(messages, role, content) {
    const message = createElement(
      'div',
      `pains-chatbot__message pains-chatbot__message--${role}`,
      content
    );

    messages.appendChild(message);

    if (messages.parentElement) {
      messages.parentElement.scrollTop = messages.parentElement.scrollHeight;
    }
  }

  function setLoading(state, controls) {
    for (const control of controls) {
      control.disabled = state;
    }
  }

  function setStatus(status, authenticated) {
    status.textContent = authenticated ? '인증됨' : '인증 필요';
  }

  injectStyle();

  const identity = loadIdentity();
  const root = createElement('div', 'pains-chatbot');
  root.id = ROOT_ID;

  const launcher = createElement('button', 'pains-chatbot__launcher', 'PAINS');
  launcher.type = 'button';
  launcher.setAttribute('aria-label', 'PAINS 챗봇 열기');

  const panel = createElement('section', 'pains-chatbot__panel');
  panel.setAttribute('aria-label', 'PAINS 챗봇');

  const header = createElement('header', 'pains-chatbot__header');
  const brand = createElement('div', 'pains-chatbot__brand');
  const title = createElement('h2', 'pains-chatbot__title', 'PAINS 챗봇');
  const status = createElement('div', 'pains-chatbot__status', '인증 필요');
  const closeButton = createElement('button', 'pains-chatbot__close', '×');
  closeButton.type = 'button';
  closeButton.setAttribute('aria-label', '닫기');
  brand.append(title, status);
  header.append(brand, closeButton);

  const identityArea = createElement('div', 'pains-chatbot__identity');
  const studentIdInput = createElement('input', 'pains-chatbot__field');
  studentIdInput.placeholder = '학번';
  studentIdInput.inputMode = 'numeric';
  studentIdInput.autocomplete = 'off';
  studentIdInput.value = identity.studentId || '';
  const nameInput = createElement('input', 'pains-chatbot__field');
  nameInput.placeholder = '이름';
  nameInput.autocomplete = 'name';
  nameInput.value = identity.name || '';
  identityArea.append(studentIdInput, nameInput);

  const tabs = createElement('nav', 'pains-chatbot__tabs');
  const workspace = createElement('main', 'pains-chatbot__workspace');
  const tabItems = [
    { id: 'lookup', label: '조회' },
    { id: 'chat', label: '문의' },
  ];
  const tabButtons = tabItems.map((item) => {
    const button = createElement('button', 'pains-chatbot__tab', item.label);
    button.type = 'button';
    button.dataset.tab = item.id;
    button.setAttribute('aria-pressed', item.id === 'lookup' ? 'true' : 'false');
    tabs.appendChild(button);

    return button;
  });

  const lookupPane = createElement('section', 'pains-chatbot__pane pains-chatbot__pane--active');
  lookupPane.dataset.pane = 'lookup';
  const actions = createElement('div', 'pains-chatbot__actions');
  const actionItems = [
    { label: '출석률 확인', meta: 'Members', intent: 'attendanceRate' },
    { label: '결석계 확인', meta: 'Members + Requests', intent: 'absenceUsage' },
    { label: '활동 기록', meta: 'Members', intent: 'memberSummary' },
    { label: '출석 기준', meta: 'Members + Schedule', intent: 'attendancePlan' },
    { label: '남은 일정', meta: 'Schedule', intent: 'upcomingSchedule' },
  ];
  const actionButtons = actionItems.map((action) => {
    const button = createElement('button', 'pains-chatbot__action');
    const label = createElement('span', 'pains-chatbot__action-label', action.label);
    const meta = createElement('span', 'pains-chatbot__action-meta', action.meta);
    button.type = 'button';
    button.dataset.intent = action.intent;
    button.append(label, meta);
    actions.appendChild(button);

    return button;
  });
  lookupPane.appendChild(actions);

  const chatPane = createElement('section', 'pains-chatbot__pane');
  chatPane.dataset.pane = 'chat';
  const messages = createElement('div', 'pains-chatbot__messages');
  appendMessage(messages, 'assistant', '안녕하세요. PAINS 챗봇입니다.');
  chatPane.appendChild(messages);

  workspace.append(lookupPane, chatPane);

  const composer = createElement('form', 'pains-chatbot__composer');
  const input = createElement('textarea', 'pains-chatbot__textarea');
  input.placeholder = '문의 입력';
  input.rows = 1;
  const sendButton = createElement('button', 'pains-chatbot__send', '→');
  sendButton.type = 'submit';
  sendButton.setAttribute('aria-label', '전송');
  composer.append(input, sendButton);

  panel.append(header, identityArea, tabs, workspace, composer);
  root.append(panel, launcher);
  document.body.appendChild(root);

  const history = [];
  const controls = [
    studentIdInput,
    nameInput,
    input,
    sendButton,
    ...tabButtons,
    ...actionButtons,
  ];

  function getCurrentIdentity() {
    return {
      studentId: studentIdInput.value.trim(),
      name: nameInput.value.trim(),
    };
  }

  function setActiveTab(tabId) {
    for (const button of tabButtons) {
      const active = button.dataset.tab === tabId;
      button.classList.toggle('pains-chatbot__tab--active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    }

    for (const pane of workspace.querySelectorAll('.pains-chatbot__pane')) {
      pane.classList.toggle('pains-chatbot__pane--active', pane.dataset.pane === tabId);
    }
  }

  async function requestJson(body) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || '요청에 실패했습니다.');
    }

    return data;
  }

  async function sendRequest({ body, displayText, useHistory = false }) {
    const currentIdentity = getCurrentIdentity();
    const requestBody = {
      ...body,
      ...currentIdentity,
    };

    if (useHistory && body.message) {
      requestBody.history = history.slice(-8);
      history.push({ role: 'user', content: body.message });
    }

    saveIdentity(currentIdentity);
    setActiveTab('chat');
    appendMessage(messages, 'user', displayText);
    setLoading(true, controls);

    try {
      const data = await requestJson(requestBody);

      if (typeof data.authenticated === 'boolean') {
        setStatus(status, data.authenticated);
      }
      appendMessage(messages, 'assistant', data.reply);

      if (useHistory) {
        history.push({ role: 'assistant', content: data.reply });
      }
    } catch (error) {
      setStatus(status, false);
      appendMessage(messages, 'assistant', error.message || '잠시 후 다시 시도해주세요.');
    } finally {
      setLoading(false, controls);
    }
  }

  launcher.addEventListener('click', () => {
    root.classList.toggle('pains-chatbot--open');

    if (root.classList.contains('pains-chatbot--open')) {
      studentIdInput.focus();
    }
  });

  closeButton.addEventListener('click', () => {
    root.classList.remove('pains-chatbot--open');
    launcher.focus();
  });

  tabs.addEventListener('click', (event) => {
    const button = event.target.closest('.pains-chatbot__tab');

    if (!button) {
      return;
    }

    setActiveTab(button.dataset.tab);

    if (button.dataset.tab === 'chat') {
      input.focus();
    }
  });

  actions.addEventListener('click', async (event) => {
    const button = event.target.closest('.pains-chatbot__action');

    if (!button) {
      return;
    }

    await sendRequest({
      body: { intent: button.dataset.intent },
      displayText: button.querySelector('.pains-chatbot__action-label').textContent,
      useHistory: false,
    });
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      composer.requestSubmit();
    }
  });

  composer.addEventListener('submit', async (event) => {
    event.preventDefault();

    const message = input.value.trim();

    if (!message) {
      return;
    }

    input.value = '';
    await sendRequest({
      body: { message },
      displayText: message,
      useHistory: true,
    });
    input.focus();
  });
})();
