// Sổ đăng ký engine theo từng loại (design, motion, scene).
// Engine nặng tải lười qua loader; engine cần gọi đồng bộ (motion) được cung cấp sẵn một instance.
export class EngineRegistry {
  static STORAGE_PREFIX = 'momevia:engine:';

  #kind;
  #base;
  #defaultId;
  #storage;
  #entries = new Map();
  #instances = new Map();

  constructor(kind, base, { defaultId, storage } = {}) {
    this.#kind = kind;
    this.#base = base;
    this.#defaultId = defaultId;
    this.#storage = storage;
  }

  get kind() {
    return this.#kind;
  }

  get ids() {
    return [...this.#entries.keys()];
  }

  // loader: () => Promise<lớp engine>; dùng import() để engine chỉ tải khi cần.
  register(id, loader) {
    this.#assertNew(id);
    this.#entries.set(id, { loader });
    return this;
  }

  // Engine đã khởi tạo sẵn, dùng được đồng bộ.
  provide(instance) {
    this.#check(instance, instance?.id);
    this.#assertNew(instance.id);
    this.#entries.set(instance.id, { instance });
    this.#instances.set(instance.id, instance);
    return this;
  }

  // Engine ưu tiên: giá trị QA trong localStorage chỉ có hiệu lực khi khớp một id đã đăng ký.
  preferred() {
    try {
      const value = (this.#storage ?? globalThis.localStorage)?.getItem(EngineRegistry.STORAGE_PREFIX + this.#kind);
      if (value && this.#entries.has(value)) return value;
    } catch { /* Không có localStorage: dùng mặc định. */ }
    return this.#defaultId;
  }

  current() {
    const instance = this.#instances.get(this.preferred()) ?? this.#instances.get(this.#defaultId);
    if (!instance) throw new Error(`Engine ${this.#kind} "${this.preferred()}" cần tải bằng resolve().`);
    return instance;
  }

  async resolve(id = this.preferred()) {
    if (this.#instances.has(id)) return this.#instances.get(id);
    const entry = this.#entries.get(id);
    if (!entry) throw new Error(`Chưa đăng ký engine ${this.#kind} "${id}".`);
    const Engine = await entry.loader();
    const instance = new Engine();
    this.#check(instance, id);
    this.#instances.set(id, instance);
    return instance;
  }

  #assertNew(id) {
    if (!/^[a-z0-9-]+$/.test(id ?? '')) throw new RangeError(`Mã engine không hợp lệ: ${id}`);
    if (this.#entries.has(id)) throw new Error(`Engine ${this.#kind} "${id}" đã được đăng ký.`);
  }

  #check(instance, id) {
    if (!(instance instanceof this.#base)) throw new TypeError(`Engine ${this.#kind} phải kế thừa ${this.#base.name}.`);
    if (instance.id !== id) throw new TypeError(`Engine "${instance.id}" đăng ký sai mã "${id}".`);
  }
}
