const data = window.MLP_DATA;
const form = document.querySelector("#entryForm");
const adminPasswordHash = "985d27b004fb15c651f4c935397cb987825b40b241fc07dc24253e545d5d9e66";
const adminSessionKey = "mlp_signal_admin_logged_in";

async function sha256(value) {
  const data = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function setLoginState(isLoggedIn) {
  document.body.classList.toggle("locked", !isLoggedIn);
  document.querySelector("#loginGate").classList.toggle("hidden", isLoggedIn);
  if (isLoggedIn) {
    sessionStorage.setItem(adminSessionKey, "1");
  } else {
    sessionStorage.removeItem(adminSessionKey);
  }
}

function setupLogin() {
  setLoginState(sessionStorage.getItem(adminSessionKey) === "1");
  document.querySelector("#loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = document.querySelector("#loginPasswordInput");
    const error = document.querySelector("#loginError");
    if (await sha256(input.value) === adminPasswordHash) {
      input.value = "";
      error.textContent = "";
      setLoginState(true);
    } else {
      error.textContent = "パスワードが違います。";
    }
  });
  document.querySelector("#logoutButton").addEventListener("click", () => setLoginState(false));
}

const fields = {
  cover: document.querySelector("#coverInput"),
  title: document.querySelector("#titleInput"),
  summary: document.querySelector("#summaryInput"),
  pref: document.querySelector("#prefInput"),
  category: document.querySelector("#categoryInput"),
  maker: document.querySelector("#makerInput"),
  city: document.querySelector("#cityInput"),
  intersection: document.querySelector("#intersectionInput"),
  address: document.querySelector("#addressInput"),
  map: document.querySelector("#mapInput"),
  video: document.querySelector("#videoInput"),
  body: document.querySelector("#bodyInput")
};
let coverImage = "";
let hasIntersection = true;
let detailPhotos = [
  { image: "", name: "青点灯", group: "点灯シーン", tags: "青, 点灯シーン" },
  { image: "", name: "黄点灯", group: "点灯シーン", tags: "黄, 点灯シーン" },
  { image: "", name: "赤点灯", group: "点灯シーン", tags: "赤, 点灯シーン" },
  { image: "", name: "銘板", group: "資料写真", tags: "銘板, メーカー確認" }
];
let editingId = "";
const storageKey = "mlp_signal_admin_entries";
const makerStorageKey = "mlp_signal_makers";
const categoryStorageKey = "mlp_signal_categories";
const topImageStorageKey = "mlp_signal_top_images";
const prefImageStorageKey = "mlp_signal_pref_images";
const termsStorageKey = "mlp_signal_terms";
const photoTagStorageKey = "mlp_signal_photo_tags";
let pendingTermImage = "";

fields.pref.innerHTML = data.prefectures.map((pref) => `<option>${pref}</option>`).join("");
fields.pref.value = "東京都";
document.querySelector("#categoryPrefInput").innerHTML = data.prefectures.map((pref) => `<option>${pref}</option>`).join("");
document.querySelector("#categoryPrefInput").value = "東京都";
document.querySelector("#prefSettingInput").innerHTML = data.prefectures.map((pref) => `<option>${pref}</option>`).join("");
document.querySelector("#prefSettingInput").value = "東京都";

function readJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function dataKeys() {
  return [
    storageKey,
    makerStorageKey,
    categoryStorageKey,
    topImageStorageKey,
    prefImageStorageKey,
    termsStorageKey,
    photoTagStorageKey
  ];
}

function collectBackupData() {
  return {
    exportedAt: new Date().toISOString(),
    version: 1,
    data: Object.fromEntries(dataKeys().map((key) => [key, readJson(key, null)]))
  };
}

function publicDataFiles() {
  return {
    "entries.json": readJson(storageKey, []),
    "makers.json": readJson(makerStorageKey, []),
    "categories.json": readJson(categoryStorageKey, {}),
    "top-images.json": readJson(topImageStorageKey, []),
    "pref-images.json": readJson(prefImageStorageKey, {}),
    "terms.json": readJson(termsStorageKey, []),
    "photo-tags.json": readJson(photoTagStorageKey, [])
  };
}

function publicDataBundle() {
  return {
    exportedAt: new Date().toISOString(),
    version: 1,
    files: publicDataFiles()
  };
}

function backupFileName() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  const stamp = [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate())
  ].join("") + "-" + [
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds())
  ].join("");
  return `MLP信号機_データ保存用ファイル_${stamp}.json`;
}

function refreshAllPanels() {
  syncSelectOptions();
  renderPhotoEditor();
  renderSavedEntries();
  renderIntersectionMode();
  renderTopManager();
  renderPrefImageManager();
  renderTermsManager();
  syncTermPlaceholders();
  render();
}

function makers() {
  const defaults = ["日本信号", "京三製作所", "コイト電工", "信号電材", "名古屋電機工業", "その他", "不明"];
  const saved = makerRecords().map((maker) => maker.name);
  const used = savedEntries().map((entry) => entry.maker).filter(Boolean);
  return Array.from(new Set([...defaults, ...saved, ...used]));
}

function makerRecords() {
  const raw = readJson(makerStorageKey, []);
  return raw.map((item) => {
    if (typeof item === "string") return { name: item, aliases: [] };
    return { name: item.name, aliases: item.aliases || [] };
  }).filter((item) => item.name);
}

function photoTags() {
  const defaults = ["青点灯", "黄点灯", "赤点灯", "銘板", "背面", "側面", "交差点全景", "設置状況", "右折矢印", "左折矢印"];
  const saved = readJson(photoTagStorageKey, []);
  const used = detailPhotos.flatMap((photo) => (photo.tags || "").split(",").map((tag) => tag.trim()).filter(Boolean));
  return Array.from(new Set([...defaults, ...saved, ...used]));
}

function categoryMap() {
  const base = { ...data.categories };
  const saved = readJson(categoryStorageKey, {});
  savedEntries().forEach((entry) => {
    if (!entry.pref || !entry.category) return;
    if (!base[entry.pref]) base[entry.pref] = [];
    base[entry.pref].push(entry.category);
  });
  Object.entries(saved).forEach(([pref, categories]) => {
    if (!base[pref]) base[pref] = [];
    base[pref].push(...categories);
  });
  Object.keys(base).forEach((pref) => {
    base[pref] = Array.from(new Set(base[pref]));
  });
  return base;
}

function categoriesForPref(pref) {
  return categoryMap()[pref] || [];
}

function syncSelectOptions() {
  const currentMaker = fields.maker.value || "日本信号";
  const currentCategory = fields.category.value || "角型灯器";
  fields.maker.innerHTML = makers().map((maker) => `<option>${maker}</option>`).join("");
  const categories = categoriesForPref(fields.pref.value);
  fields.category.innerHTML = (categories.length ? categories : ["準備中"]).map((category) => `<option>${category}</option>`).join("");
  fields.maker.value = makers().includes(currentMaker) ? currentMaker : fields.maker.options[0]?.value || "";
  fields.category.value = categories.includes(currentCategory) ? currentCategory : fields.category.options[0]?.value || "";
  renderManagers();
}

function intersectionText(entry) {
  if (!entry.hasIntersection) return "交差点名なし";
  return entry.intersection || "交差点名未入力";
}

function groupedPhotos() {
  return detailPhotos.reduce((groups, photo) => {
    const groupName = photo.group || "その他";
    if (!groups[groupName]) groups[groupName] = [];
    groups[groupName].push(photo);
    return groups;
  }, {});
}

function photoImageMarkup(photo) {
  if (photo.image) {
    return `<img src="${photo.image}" alt="">`;
  }
  return `<div class="photo-placeholder"><span>画像</span></div>`;
}

function renderPhotoEditor() {
  const list = document.querySelector("#detailPhotoList");
  list.innerHTML = detailPhotos.map((photo, index) => `
    <article class="detail-photo-item">
      <label class="photo-pick">
        ${photoImageMarkup(photo)}
        <span>画像を選ぶ</span>
        <input type="file" accept="image/*" data-photo-file="${index}">
      </label>
      <div class="photo-fields">
        <label>
          写真名
          <input type="text" value="${photo.name}" data-photo-name="${index}" placeholder="例: 銘板">
        </label>
        <label>
          グループ
          <select data-photo-group="${index}">
            ${["点灯シーン", "資料写真", "設置状況", "その他"].map((group) => `<option${group === photo.group ? " selected" : ""}>${group}</option>`).join("")}
          </select>
        </label>
        <label>
          タグ
          <input type="text" value="${photo.tags}" data-photo-tags="${index}" placeholder="例: 銘板, 日本信号">
        </label>
        <div class="photo-tag-suggestions">
          ${photoTags().map((tag) => `<button type="button" data-suggest-photo-tag="${index}" data-tag="${tag}">${tag}</button>`).join("")}
        </div>
      </div>
      <button class="remove-photo-button" type="button" data-photo-remove="${index}">削除</button>
    </article>
  `).join("");

  list.querySelectorAll("[data-photo-file]").forEach((input) => {
    input.addEventListener("change", async () => {
      const file = input.files[0];
      if (!file) return;
      detailPhotos[Number(input.dataset.photoFile)].image = await compressImage(file);
      renderPhotoEditor();
      render();
    });
  });

  list.querySelectorAll("[data-photo-name]").forEach((input) => {
    input.addEventListener("input", () => {
      detailPhotos[Number(input.dataset.photoName)].name = input.value;
      render();
    });
  });

  list.querySelectorAll("[data-photo-group]").forEach((select) => {
    select.addEventListener("change", () => {
      detailPhotos[Number(select.dataset.photoGroup)].group = select.value;
      render();
    });
  });

  list.querySelectorAll("[data-photo-tags]").forEach((input) => {
    input.addEventListener("input", () => {
      detailPhotos[Number(input.dataset.photoTags)].tags = input.value;
      render();
    });
  });

  list.querySelectorAll("[data-suggest-photo-tag]").forEach((button) => {
    button.addEventListener("click", () => {
      const index = Number(button.dataset.suggestPhotoTag);
      const tag = button.dataset.tag;
      const current = detailPhotos[index].tags.split(",").map((item) => item.trim()).filter(Boolean);
      detailPhotos[index].tags = Array.from(new Set([...current, tag])).join(", ");
      renderPhotoEditor();
      render();
    });
  });

  list.querySelectorAll("[data-photo-remove]").forEach((button) => {
    button.addEventListener("click", () => {
      detailPhotos.splice(Number(button.dataset.photoRemove), 1);
      renderPhotoEditor();
      render();
    });
  });
}

function coverMarkup() {
  if (coverImage) {
    return `<img src="${coverImage}" alt="">`;
  }
  return `<div class="entry-thumb tone-0"><i></i><i></i><i></i></div>`;
}

function render() {
  const item = currentEntry("preview");

  document.querySelector("#cardPreview").innerHTML = `
    <article class="entry-card preview-card">
      ${coverMarkup()}
      <div>
        <p class="meta">${item.pref} / ${item.maker}</p>
        <h3>${item.title || "タイトル未入力"}</h3>
        <p class="location-line">${item.city || "市区町村未入力"} / ${intersectionText(item)}</p>
        <p>${item.summary || "短い説明がここに入ります。"}</p>
        <span>#${item.category || "カテゴリ"}</span>
      </div>
    </article>
  `;

  document.querySelector("#detailPreview").innerHTML = `
    <article class="detail-preview">
      <header>
        <p class="meta">${item.pref} / ${item.city} / ${item.maker}</p>
        <h2>${item.title || "タイトル未入力"}</h2>
      </header>
      <div class="detail-cover">${coverMarkup()}</div>
      ${Object.entries(groupedPhotos()).map(([group, photos]) => `
        <section>
          <h3>${group}</h3>
          <div class="detail-photo-grid">
            ${photos.map((photo) => `
              <figure>
                ${photoImageMarkup(photo)}
                <figcaption>
                  <strong>${photo.name || "写真名未入力"}</strong>
                  <span>${photo.tags || "タグなし"}</span>
                </figcaption>
              </figure>
            `).join("")}
          </div>
        </section>
      `).join("")}
      <dl>
        <div><dt>交差点名</dt><dd>${intersectionText(item)}</dd></div>
        <div><dt>住所</dt><dd>${item.address || "未入力"}</dd></div>
        <div><dt>Google Map</dt><dd>${item.map ? "リンクあり" : "未入力"}</dd></div>
        <div><dt>動画</dt><dd>${item.video ? "リンクあり" : "未入力"}</dd></div>
      </dl>
      <p>${item.body || "解説がここに入ります。"}</p>
    </article>
  `;
}

function currentEntry(status) {
  return {
    id: editingId || `entry-${Date.now()}`,
    status,
    coverImage,
    detailPhotos: detailPhotos.map((photo) => ({ ...photo })),
    title: fields.title.value,
    summary: fields.summary.value,
    pref: fields.pref.value,
    category: fields.category.value,
    maker: fields.maker.value,
    city: fields.city.value,
    hasIntersection,
    intersection: fields.intersection.value,
    address: fields.address.value,
    map: fields.map.value,
    video: fields.video.value,
    body: fields.body.value,
    updatedAt: new Date().toISOString()
  };
}

function savedEntries() {
  return readJson(storageKey, []);
}

function saveEntry(status) {
  const entry = currentEntry(status);
  const entries = savedEntries();
  const index = entries.findIndex((item) => item.id === entry.id);
  if (index >= 0) {
    entries[index] = entry;
  } else {
    entries.unshift(entry);
  }
  editingId = entry.id;
  localStorage.setItem(storageKey, JSON.stringify(entries));
  renderSavedEntries();
}

function loadEntry(id) {
  const entry = savedEntries().find((item) => item.id === id);
  if (!entry) return;
  editingId = entry.id;
  coverImage = entry.coverImage || "";
  detailPhotos = entry.detailPhotos?.length ? entry.detailPhotos.map((photo) => ({ ...photo })) : [];
  fields.title.value = entry.title || "";
  fields.summary.value = entry.summary || "";
  fields.pref.value = entry.pref || "東京都";
  syncSelectOptions();
  fields.category.value = entry.category || "";
  fields.maker.value = entry.maker || "";
  fields.city.value = entry.city || "";
  hasIntersection = entry.hasIntersection !== false;
  fields.intersection.value = entry.intersection || "";
  fields.address.value = entry.address || "";
  fields.map.value = entry.map || "";
  fields.video.value = entry.video || "";
  fields.body.value = entry.body || "";
  renderPhotoEditor();
  renderIntersectionMode();
  render();
}

function renderManagers() {
  const makerList = document.querySelector("#makerList");
  const categoryList = document.querySelector("#categoryList");
  const photoTagList = document.querySelector("#photoTagList");
  if (!makerList || !categoryList || !photoTagList) return;
  const recordsByName = new Map(makerRecords().map((maker) => [maker.name, maker]));
  makerList.innerHTML = makers().map((maker) => {
    const record = recordsByName.get(maker);
    return `
      <article class="maker-admin-item">
        <strong>${maker}</strong>
        <span>${record?.aliases?.length ? `別名: ${record.aliases.join(" / ")}` : "別名なし"}</span>
      </article>
    `;
  }).join("");
  const pref = document.querySelector("#categoryPrefInput").value;
  categoryList.innerHTML = (categoriesForPref(pref).length ? categoriesForPref(pref) : ["この県のカテゴリは未追加"]).map((category) => `<span>${category}</span>`).join("");
  photoTagList.innerHTML = photoTags().map((tag) => `<span>${tag}</span>`).join("");
}

function publishedEntries() {
  return savedEntries().filter((entry) => entry.status === "published");
}

function topImages() {
  return readJson(topImageStorageKey, []);
}

function prefImages() {
  return readJson(prefImageStorageKey, {});
}

function terms() {
  return readJson(termsStorageKey, []);
}

function entriesForPref(pref) {
  return publishedEntries().filter((entry) => entry.pref === pref);
}

function renderTopManager() {
  const entrySelect = document.querySelector("#topEntryInput");
  const topList = document.querySelector("#topImageList");
  if (!entrySelect || !topList) return;

  const published = publishedEntries();
  entrySelect.innerHTML = published.length
    ? published.map((entry) => `<option value="${entry.id}">${entry.title || "タイトル未入力"} / ${entry.pref || ""}</option>`).join("")
    : `<option value="">公開済みの紹介がありません</option>`;

  const items = topImages();
  if (!items.length) {
    topList.innerHTML = `<p class="empty-note">まだトップ画像は設定されていません。</p>`;
    return;
  }

  topList.innerHTML = items.map((item, index) => `
    <article class="top-image-item">
      ${item.image ? `<img src="${item.image}" alt="">` : `<div class="photo-placeholder"><span>画像</span></div>`}
      <div>
        <strong>${item.title || "表示名未入力"}</strong>
        <p>${item.pref || ""} / ${item.category || ""}</p>
      </div>
      <button type="button" data-remove-top="${index}">削除</button>
    </article>
  `).join("");

  topList.querySelectorAll("[data-remove-top]").forEach((button) => {
    button.addEventListener("click", () => {
      const next = topImages();
      next.splice(Number(button.dataset.removeTop), 1);
      writeJson(topImageStorageKey, next);
      renderTopManager();
    });
  });
}

function renderPrefImageManager() {
  const pref = document.querySelector("#prefSettingInput").value;
  const entrySelect = document.querySelector("#prefEntryInput");
  const list = document.querySelector("#prefImageList");
  if (!entrySelect || !list) return;

  const entries = entriesForPref(pref);
  entrySelect.innerHTML = entries.length
    ? entries.map((entry) => `<option value="${entry.id}">${entry.title || "タイトル未入力"} / ${entry.category || ""}</option>`).join("")
    : `<option value="">この県の公開済み紹介がありません</option>`;

  const settings = prefImages()[pref] || { cover: null, pickups: [] };
  const cover = settings.cover;
  const pickups = settings.pickups || [];
  list.innerHTML = `
    <div class="pref-image-setting">
      <h4>都道府県一覧用</h4>
      ${cover ? topImageItemMarkup(cover, "cover") : `<p class="empty-note">未設定です。</p>`}
    </div>
    <div class="pref-image-setting">
      <h4>県ページピックアップ</h4>
      ${pickups.length ? pickups.map((item, index) => topImageItemMarkup(item, `pickup-${index}`)).join("") : `<p class="empty-note">未設定です。</p>`}
    </div>
  `;

  list.querySelectorAll("[data-remove-pref-image]").forEach((button) => {
    button.addEventListener("click", () => {
      const all = prefImages();
      const current = all[pref] || { cover: null, pickups: [] };
      const target = button.dataset.removePrefImage;
      if (target === "cover") current.cover = null;
      if (target.startsWith("pickup-")) current.pickups.splice(Number(target.replace("pickup-", "")), 1);
      all[pref] = current;
      writeJson(prefImageStorageKey, all);
      renderPrefImageManager();
    });
  });
}

function topImageItemMarkup(item, key) {
  return `
    <article class="top-image-item">
      ${item.image ? `<img src="${item.image}" alt="">` : `<div class="photo-placeholder"><span>画像</span></div>`}
      <div>
        <strong>${item.title || "タイトル未入力"}</strong>
        <p>${item.pref || ""} / ${item.category || ""}</p>
      </div>
      <button type="button" data-remove-pref-image="${key}">削除</button>
    </article>
  `;
}

function termGroupName(group) {
  return {
    lens: "レンズ",
    nickname: "灯器の愛称",
    glossary: "用語集"
  }[group] || "用語集";
}

function termPlaceholder(group) {
  return {
    lens: {
      title: "例: 300mmレンズ",
      body: "レンズの大きさ、見え方、使われる灯器、写真で見るポイントなどを入力",
      fields: [
        ["feature", "特徴", "例: 大きく見やすく、古い灯器でも多く見られる"],
        ["identify", "見分け方", "例: レンズ径や表面の模様を見る"],
        ["related", "関連する灯器", "例: 角型灯器、丸型灯器"]
      ]
    },
    nickname: {
      title: "例: 角型灯器",
      body: "呼び方、見た目の特徴、どんな時代や地域で見られるかなどを入力",
      fields: [
        ["appearance", "見た目の特徴", "例: 四角い筐体で、古い車両用灯器に見られる"],
        ["note", "呼び方の補足", "例: サイト内で使う愛称。正式名称とは異なる場合あり"],
        ["example", "代表例", "例: 東京都の〇〇交差点"]
      ]
    },
    glossary: {
      title: "例: 銘板",
      body: "言葉の意味、確認できる場所、見ると分かる情報などを入力",
      fields: [
        ["meaning", "意味", "例: メーカーや型式などが書かれた板"],
        ["note", "補足説明", "例: 灯器の側面や背面に付いていることが多い"]
      ]
    }
  }[group] || {
    title: "例: 用語名",
    body: "説明文を入力",
    fields: []
  };
}

function syncTermPlaceholders() {
  const group = document.querySelector("#termGroupInput").value;
  const placeholders = termPlaceholder(group);
  document.querySelector("#termTitleInput").placeholder = placeholders.title;
  document.querySelector("#termBodyInput").placeholder = placeholders.body;
  document.querySelector("#termExtraFields").innerHTML = placeholders.fields.map(([key, label, placeholder]) => `
    <label>
      ${label}
      <input type="text" data-term-extra="${key}" data-term-label="${label}" placeholder="${placeholder}">
    </label>
  `).join("");
}

function renderTermsManager() {
  const list = document.querySelector("#termList");
  if (!list) return;
  const items = terms();
  if (!items.length) {
    list.innerHTML = `<p class="empty-note">まだ用語は追加されていません。</p>`;
    return;
  }
  list.innerHTML = items.map((item, index) => `
    <article class="term-admin-item">
      ${item.image ? `<img src="${item.image}" alt="">` : `<div class="photo-placeholder"><span>画像</span></div>`}
      <div>
        <strong>${item.title || "用語名未入力"}</strong>
        <p>${termGroupName(item.group)}</p>
      </div>
      <button type="button" data-remove-term="${index}">削除</button>
    </article>
  `).join("");

  list.querySelectorAll("[data-remove-term]").forEach((button) => {
    button.addEventListener("click", () => {
      const next = terms();
      next.splice(Number(button.dataset.removeTerm), 1);
      writeJson(termsStorageKey, next);
      renderTermsManager();
    });
  });
}

function renderIntersectionMode() {
  document.querySelectorAll("[data-intersection]").forEach((button) => {
    button.classList.toggle("active", button.dataset.intersection === (hasIntersection ? "has" : "none"));
  });
  fields.intersection.disabled = !hasIntersection;
  document.querySelector("#intersectionNameField").classList.toggle("disabled-field", !hasIntersection);
}

function renderSavedEntries() {
  const list = document.querySelector("#savedEntries");
  const entries = savedEntries();
  if (!entries.length) {
    list.innerHTML = `<p class="empty-note">まだ保存した紹介はありません。</p>`;
    return;
  }
  list.innerHTML = entries.map((entry) => `
    <article class="saved-entry">
      <div>
        <strong>${entry.title || "タイトル未入力"}</strong>
        <p>${entry.pref || "都道府県未設定"} / ${entry.category || "カテゴリ未設定"} / ${entry.maker || "メーカー未設定"}</p>
        <span>${entry.status === "published" ? "公開" : "下書き"}</span>
      </div>
      <button type="button" data-load-entry="${entry.id}">編集する</button>
    </article>
  `).join("");

  list.querySelectorAll("[data-load-entry]").forEach((button) => {
    button.addEventListener("click", () => loadEntry(button.dataset.loadEntry));
  });
  renderTopManager();
  renderPrefImageManager();
}

function compressImage(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const max = 1200;
        const scale = Math.min(1, max / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/webp", 0.82));
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

fields.cover.addEventListener("change", async () => {
  const file = fields.cover.files[0];
  if (!file) return;
  coverImage = await compressImage(file);
  render();
});

form.addEventListener("input", render);

document.querySelector("#addPhotoButton").addEventListener("click", () => {
  detailPhotos.push({ image: "", name: "", group: "点灯シーン", tags: "" });
  renderPhotoEditor();
  render();
});

document.querySelector("#saveDraftButton").addEventListener("click", () => saveEntry("draft"));
document.querySelector("#savePublishButton").addEventListener("click", () => saveEntry("published"));

document.querySelector("#addMakerButton").addEventListener("click", () => {
  const input = document.querySelector("#newMakerInput");
  const aliasesInput = document.querySelector("#newMakerAliasesInput");
  const value = input.value.trim();
  if (!value) return;
  const aliases = aliasesInput.value.split(",").map((alias) => alias.trim()).filter(Boolean);
  const records = makerRecords();
  const existing = records.find((maker) => maker.name === value);
  const next = existing
    ? records.map((maker) => maker.name === value ? { ...maker, aliases: Array.from(new Set([...maker.aliases, ...aliases])) } : maker)
    : [...records, { name: value, aliases }];
  writeJson(makerStorageKey, next);
  input.value = "";
  aliasesInput.value = "";
  syncSelectOptions();
  fields.maker.value = value;
  render();
});

document.querySelector("#addCategoryButton").addEventListener("click", () => {
  const pref = document.querySelector("#categoryPrefInput").value;
  const input = document.querySelector("#newCategoryInput");
  const value = input.value.trim();
  if (!value) return;
  const saved = readJson(categoryStorageKey, {});
  saved[pref] = Array.from(new Set([...(saved[pref] || []), value]));
  writeJson(categoryStorageKey, saved);
  input.value = "";
  const oldPref = fields.pref.value;
  fields.pref.value = pref;
  syncSelectOptions();
  fields.pref.value = oldPref === pref ? pref : oldPref;
  syncSelectOptions();
  if (fields.pref.value === pref) fields.category.value = value;
  render();
});

document.querySelector("#addPhotoTagButton").addEventListener("click", () => {
  const input = document.querySelector("#newPhotoTagInput");
  const value = input.value.trim();
  if (!value) return;
  writeJson(photoTagStorageKey, Array.from(new Set([...readJson(photoTagStorageKey, []), value])));
  input.value = "";
  renderManagers();
  renderPhotoEditor();
});

document.querySelector("#addTopImageButton").addEventListener("click", () => {
  const entryId = document.querySelector("#topEntryInput").value;
  const entry = publishedEntries().find((item) => item.id === entryId);
  if (!entry) return;
  const titleInput = document.querySelector("#topTitleInput");
  const item = {
    entryId: entry.id,
    title: titleInput.value.trim() || entry.title || "トップ画像",
    image: entry.coverImage,
    pref: entry.pref,
    category: entry.category,
    link: `#entry/${entry.id}`,
    type: "signal"
  };
  writeJson(topImageStorageKey, [...topImages(), item].slice(0, 6));
  titleInput.value = "";
  renderTopManager();
});

function selectedPrefImageItem() {
  const pref = document.querySelector("#prefSettingInput").value;
  const entryId = document.querySelector("#prefEntryInput").value;
  const entry = entriesForPref(pref).find((item) => item.id === entryId);
  if (!entry) return null;
  return {
    entryId: entry.id,
    title: entry.title || "県画像",
    image: entry.coverImage,
    pref: entry.pref,
    category: entry.category,
    link: `#entry/${entry.id}`
  };
}

document.querySelector("#setPrefCoverButton").addEventListener("click", () => {
  const pref = document.querySelector("#prefSettingInput").value;
  const item = selectedPrefImageItem();
  if (!item) return;
  const all = prefImages();
  all[pref] = { ...(all[pref] || { pickups: [] }), cover: item };
  writeJson(prefImageStorageKey, all);
  renderPrefImageManager();
});

document.querySelector("#addPrefPickupButton").addEventListener("click", () => {
  const pref = document.querySelector("#prefSettingInput").value;
  const item = selectedPrefImageItem();
  if (!item) return;
  const all = prefImages();
  const current = all[pref] || { cover: null, pickups: [] };
  current.pickups = [...(current.pickups || []), item].slice(0, 3);
  all[pref] = current;
  writeJson(prefImageStorageKey, all);
  renderPrefImageManager();
});

document.querySelector("#termImageInput").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  pendingTermImage = await compressImage(file);
});

document.querySelector("#termGroupInput").addEventListener("change", syncTermPlaceholders);

document.querySelector("#addTermButton").addEventListener("click", () => {
  const group = document.querySelector("#termGroupInput").value;
  const title = document.querySelector("#termTitleInput").value.trim();
  const body = document.querySelector("#termBodyInput").value.trim();
  if (!title) return;
  const extras = Array.from(document.querySelectorAll("[data-term-extra]")).map((input) => ({
    key: input.dataset.termExtra,
    label: input.dataset.termLabel,
    value: input.value.trim()
  })).filter((item) => item.value);
  const item = {
    id: `term-${Date.now()}`,
    group,
    title,
    body,
    extras,
    image: pendingTermImage,
    updatedAt: new Date().toISOString()
  };
  writeJson(termsStorageKey, [item, ...terms()]);
  document.querySelector("#termTitleInput").value = "";
  document.querySelector("#termBodyInput").value = "";
  document.querySelector("#termImageInput").value = "";
  pendingTermImage = "";
  syncTermPlaceholders();
  renderTermsManager();
});

document.querySelector("#exportDataButton").addEventListener("click", () => {
  const backup = collectBackupData();
  const text = JSON.stringify(backup, null, 2);
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.querySelector("#manualDownloadLink");
  const status = document.querySelector("#exportStatus");
  const textArea = document.querySelector("#exportTextArea");
  const fileName = backupFileName();
  link.href = url;
  link.download = fileName;
  link.hidden = false;
  textArea.value = text;
  textArea.hidden = false;
  status.textContent = `${fileName} を作りました。自動保存されない場合は、下の保存用リンクを押してください。`;
  const autoLink = document.createElement("a");
  autoLink.href = url;
  autoLink.download = fileName;
  document.body.appendChild(autoLink);
  autoLink.click();
  autoLink.remove();
});

document.querySelector("#exportPublicDataButton").addEventListener("click", () => {
  const bundle = publicDataBundle();
  const text = JSON.stringify(bundle, null, 2);
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.querySelector("#manualDownloadLink");
  const status = document.querySelector("#exportStatus");
  const textArea = document.querySelector("#exportTextArea");
  const filesBox = document.querySelector("#publicDataFiles");
  const fileName = backupFileName().replace("データ保存用ファイル", "公開用データ一式");
  link.href = url;
  link.download = fileName;
  link.hidden = false;
  textArea.value = text;
  textArea.hidden = false;
  status.textContent = `${fileName} を作りました。下に公開用JSONの中身も表示しています。`;
  filesBox.innerHTML = Object.entries(bundle.files).map(([name, value]) => `
    <details class="public-data-file">
      <summary>${name}</summary>
      <textarea rows="6" readonly>${JSON.stringify(value, null, 2)}</textarea>
    </details>
  `).join("");
  const autoLink = document.createElement("a");
  autoLink.href = url;
  autoLink.download = fileName;
  document.body.appendChild(autoLink);
  autoLink.click();
  autoLink.remove();
});

document.querySelector("#importDataInput").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  const status = document.querySelector("#importStatus");
  try {
    const backup = JSON.parse(await file.text());
    if (!backup.data) throw new Error("invalid backup");
    dataKeys().forEach((key) => {
      if (Object.prototype.hasOwnProperty.call(backup.data, key)) {
        writeJson(key, backup.data[key]);
      }
    });
    status.textContent = "読み込みました。画面に反映されています。";
    refreshAllPanels();
  } catch {
    status.textContent = "読み込めませんでした。バックアップファイルを確認してください。";
  }
  event.target.value = "";
});

fields.pref.addEventListener("change", () => {
  syncSelectOptions();
  render();
});

document.querySelector("#categoryPrefInput").addEventListener("change", renderManagers);
document.querySelector("#prefSettingInput").addEventListener("change", renderPrefImageManager);

document.querySelectorAll("[data-intersection]").forEach((button) => {
  button.addEventListener("click", () => {
    hasIntersection = button.dataset.intersection === "has";
    renderIntersectionMode();
    render();
  });
});

document.querySelectorAll("[data-preview]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-preview]").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    document.querySelector("#previewFrame").className = `preview-frame ${button.dataset.preview}`;
  });
});

setupLogin();
refreshAllPanels();
