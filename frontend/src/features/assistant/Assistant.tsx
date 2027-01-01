import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { BookOpen, MessageCircle, Search, Send, Trash2, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useSession, type User } from "../auth/Session";
import { api } from "../../services/api";
import {
  getAccountStatusAnswer,
  getGuidance,
  looksClinical,
} from "./guidance";
import { parseDataLookup, runDataLookup } from "./data-lookup";
import {
  lookUpRecord,
  parseRecordRequest,
  type RecordAction,
  type RecordChoice,
} from "./record-lookup";

type Mode = "help" | "products";
type Product = {
  id: string;
  code: string;
  name: string;
  quantity: number;
  unit: string;
  price?: string | number;
  description: string;
};
type Message = {
  id: number;
  author: "user" | "assistant";
  text: string;
  link?: { to: string; label: string };
  products?: Product[];
  warnings?: string[];
  choices?: RecordChoice[];
  action?: RecordAction;
};

const productExamples = [
  "Khẩu trang y tế",
  "Găng tay size M còn hàng",
  "Nước muối 0,9%",
];
const helpExamples: Record<string, string[]> = {
  ADMIN: ["Duyệt eKYC thế nào?", "Cấp whitelist và gắn cơ sở", "Kiểm tra nhật ký nghiệp vụ"],
  ISSUER: ["Tạo PDF kết quả khám", "Bước tiếp theo của hồ sơ", "Làm sạch CSV xét nghiệm"],
  HOLDER: ["Trạng thái eKYC của tôi", "Trạng thái hồ sơ của tôi", "Chia sẻ hồ sơ cho bác sĩ"],
  MANAGER: ["Kiểm tra nhật ký nghiệp vụ", "Đình chỉ hồ sơ thế nào?", "Xem hồ sơ y tế"],
};

const clinicalRefusal =
  "Mình chỉ hỗ trợ hướng dẫn thao tác hệ thống và tra cứu hồ sơ/sản phẩm theo quyền. Vui lòng trao đổi với bác sĩ hoặc nhân viên y tế về chẩn đoán, triệu chứng, chọn thuốc hay liều dùng.";

function formatPrice(price: Product["price"]) {
  if (price === undefined || price === null || price === "") return null;
  const amount = Number(price);
  if (!Number.isFinite(amount)) return null;
  return `${amount.toLocaleString("vi-VN")} đ`;
}

function productQuery(question: string) {
  const stockWords =
    /(?<![\p{L}\p{N}])(?:chỉ\s+|chi\s+|only\s+)?(?:còn\s+hàng|con\s+hang|in[\s-]+stock)(?:\s+(?:không|khong))?(?![\p{L}\p{N}])/giu;
  const inStock = [...question.matchAll(stockWords)].length > 0;
  const text = question
    .replace(stockWords, " ")
    .replace(/[?!]+$/, "")
    .trim()
    .replace(/\b(?:medical|surgical) masks?\b/gi, "khẩu trang y tế")
    .replace(/\bgloves?\b/gi, "găng tay")
    .replace(/\b(?:saline solution|saline)\b/gi, "nước muối");
  return { text, inStock };
}

function getRequestedSize(text: string) {
  const size = text
    .normalize("NFC")
    .toLowerCase()
    .match(
      /(?<![\p{L}\p{N}])(?:size|cỡ)\s*[:=-]?\s*(xxxs|xxs|xs|s|m|l|xl|xxl|xxxl|\d{1,3}(?:[.,]\d)?)(?![\p{L}\p{N}]|[.,]\d)/u,
    );
  return size?.[1].replace(",", ".");
}

async function findProducts(
  query: string,
  inStock: boolean,
): Promise<Omit<Message, "id" | "author">> {
  if (looksClinical(query)) {
    return { text: clinicalRefusal };
  }

  // Dùng lại API tra cứu danh mục; backend tự kiểm tra vai trò, cơ sở và quy tắc đối khớp.
  const result = await api<{
    matches: { product: Product }[];
    warnings?: string[];
  }>("/products/search-text", {
    method: "POST",
    body: JSON.stringify({
      text: query,
      inStock,
      size: getRequestedSize(query),
    }),
  });
  const products = result.matches.slice(0, 5).map(({ product }) => product);
  const warnings = (result.warnings || []).filter(
    (warning) => !warning.startsWith("Kết quả là gợi ý theo chữ đọc từ nhãn"),
  );
  if (!products.length) {
    return {
      text: inStock
        ? "Không tìm thấy sản phẩm phù hợp còn hàng trong danh mục bạn được xem."
        : "Không tìm thấy sản phẩm phù hợp trong danh mục bạn được xem. Thử nhập tên ngắn hơn hoặc dùng mã sản phẩm.",
      warnings: warnings.length ? warnings : undefined,
    };
  }
  return {
    text: `Có ${products.length} gợi ý ${inStock ? "còn hàng " : ""}từ danh mục. Kiểm tra tên, đơn giá và quy cách trên từng kết quả.`,
    products,
    warnings: warnings.length ? warnings : undefined,
    link: { to: "/products", label: "Mở danh mục sản phẩm" },
  };
}

export function AssistantWidget() {
  const { user } = useSession();
  return user ? <FloatingAssistant key={user.id} user={user} /> : null;
}

function FloatingAssistant({ user }: { user: User }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const panelId = useId();
  const titleId = useId();
  const launcher = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (location.state?.openAssistant === true) setOpen(true);
  }, [location.key, location.state]);

  useEffect(() => {
    if (open) closeButton.current?.focus({ preventScroll: true });
  }, [open]);

  function close(restoreFocus = true) {
    setOpen(false);
    if (restoreFocus) launcher.current?.focus({ preventScroll: true });
  }

  return (
    <div className="fixed bottom-3 right-3 z-[90] sm:bottom-6 sm:right-6">
      <button
        ref={launcher}
        type="button"
        aria-label={open ? "Thu gọn trợ lý" : "Mở trợ lý"}
        aria-expanded={open}
        aria-controls={panelId}
        title={open ? "Thu gọn trợ lý" : "Mở trợ lý"}
        className="flex h-14 w-14 items-center justify-center !rounded-full !p-0 shadow-lg"
        onClick={() => (open ? close() : setOpen(true))}
      >
        {open ? (
          <X size={22} aria-hidden />
        ) : (
          <MessageCircle size={24} aria-hidden />
        )}
      </button>
      <section
        id={panelId}
        role="dialog"
        aria-labelledby={titleId}
        className={`absolute bottom-[4.25rem] right-0 h-[min(35rem,calc(100dvh-6rem))] w-[calc(100vw-1.5rem)] max-w-[29rem] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl ${open ? "flex" : "hidden"}`}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            close();
          }
        }}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <h2 id={titleId} className="m-0 text-base font-semibold">
            Trợ lý Medical Ledger
          </h2>
          <button
            ref={closeButton}
            type="button"
            aria-label="Đóng cửa sổ trợ lý"
            className="secondary flex h-9 w-9 items-center justify-center !p-0"
            onClick={() => close()}
          >
            <X size={18} aria-hidden />
          </button>
        </div>
        <Chat user={user} open={open} onNavigate={() => close(false)} />
      </section>
    </div>
  );
}

function Chat({
  user,
  open,
  onNavigate,
}: {
  user: User;
  open: boolean;
  onNavigate: () => void;
}) {
  const [mode, setMode] = useState<Mode>("help");
  const [draft, setDraft] = useState("");
  const [stockOnly, setStockOnly] = useState(false);
  const [pending, setPending] = useState<Mode | null>(null);
  const [history, setHistory] = useState<Record<Mode, Message[]>>({
    help: [],
    products: [],
  });
  const serial = useRef(0);
  const guideTopic = useRef<ReturnType<typeof getGuidance>["topic"]>();
  const lastRecordId = useRef<string>();
  const lastProductQuery = useRef<string>();
  const input = useRef<HTMLInputElement>(null);
  const conversation = useRef<HTMLDivElement>(null);
  const canFindProducts = user.role === "ADMIN" || user.role === "ISSUER";
  const available = mode === "help" || canFindProducts;
  const messages = history[mode];
  const examples =
    mode === "products"
      ? productExamples
      : helpExamples[user.role] || helpExamples.HOLDER;

  useEffect(() => {
    const area = conversation.current;
    if (open && area) area.scrollTop = area.scrollHeight;
  }, [messages, mode, open, pending]);

  function append(
    channel: Mode,
    author: Message["author"],
    message: Omit<Message, "id" | "author">,
  ) {
    const id = ++serial.current;
    setHistory((previous) => ({
      ...previous,
      [channel]: [...previous[channel], { id, author, ...message }].slice(-30),
    }));
  }

  async function ask(question: string, channel: Mode) {
    if (pending || !question) return;
    append(channel, "user", { text: question });
    setDraft("");

    if (looksClinical(question)) {
      append(channel, "assistant", { text: clinicalRefusal });
      return;
    }

    if (channel === "help") {
      const accountAnswer = getAccountStatusAnswer(question, user);
      if (accountAnswer) {
        if (accountAnswer.topic) guideTopic.current = accountAnswer.topic;
        append(channel, "assistant", accountAnswer);
        return;
      }
    }

    const dataLookup =
      channel === "help" ? parseDataLookup(question, user.role) : null;
    const recordRequest =
      channel === "help" && !dataLookup
        ? parseRecordRequest(question, lastRecordId.current)
        : null;
    if (channel === "help" && !dataLookup && !recordRequest) {
      const answer = getGuidance(question, user.role, guideTopic.current);
      guideTopic.current = answer.topic;
      append(channel, "assistant", answer);
      return;
    }

    setPending(channel);
    try {
      if (dataLookup) {
        const answer = await runDataLookup(dataLookup, user);
        if (answer.topic) guideTopic.current = answer.topic;
        append(channel, "assistant", answer);
      } else if (recordRequest) {
        const answer = await lookUpRecord(recordRequest, user);
        if (answer.recordId) lastRecordId.current = answer.recordId;
        else lastRecordId.current = undefined;
        append(channel, "assistant", answer);
      } else {
        const query = productQuery(question);
        const text =
          query.text || (query.inStock ? lastProductQuery.current : "") || "";
        if (!text) {
          append(channel, "assistant", {
            text: "Nhập tên, mã hoặc quy cách sản phẩm để tìm trong danh mục.",
          });
          return;
        }
        const answer = await findProducts(text, stockOnly || query.inStock);
        if (!looksClinical(text)) lastProductQuery.current = text;
        append(channel, "assistant", answer);
      }
    } catch (error) {
      append(channel, "assistant", {
        text:
          error instanceof Error
            ? error.message
            : "Chưa tra cứu được dữ liệu. Vui lòng thử lại.",
      });
    } finally {
      setPending(null);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (available) void ask(draft.trim(), mode);
  }

  function clearHistory() {
    setHistory((previous) => ({ ...previous, [mode]: [] }));
    if (mode === "help") {
      guideTopic.current = undefined;
      lastRecordId.current = undefined;
    } else {
      lastProductQuery.current = undefined;
    }
  }

  const heading = mode === "help" ? "Hỏi đáp & Tra cứu" : "Tìm sản phẩm";
  return (
    <section className="flex min-h-0 flex-1 flex-col" aria-label={heading}>
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 p-3">
        {(["help", "products"] as const).map((channel) => (
          <button
            key={channel}
            type="button"
            aria-pressed={mode === channel}
            className={`inline-flex items-center gap-1.5 !px-2.5 !py-2 !text-sm ${mode === channel ? "" : "secondary"}`}
            onClick={() => {
              setMode(channel);
              setDraft("");
            }}
          >
            {channel === "help" ? <BookOpen size={16} /> : <Search size={16} />}
            {channel === "help" ? "Hỏi đáp & Tra cứu" : "Tìm sản phẩm"}
          </button>
        ))}
        {messages.length > 0 && (
          <button
            type="button"
            className="secondary ml-auto inline-flex items-center gap-1 !px-2 !py-1.5 !text-xs"
            aria-label="Xóa hội thoại"
            title="Xóa hội thoại"
            onClick={clearHistory}
          >
            <Trash2 size={14} aria-hidden /> Xóa
          </button>
        )}
      </div>

      {!available ? (
        <p className="m-0 p-5 text-sm text-slate-600">
          Danh mục sản phẩm dành cho ADMIN và ISSUER. Bạn có thể chuyển sang
          Hỏi đáp &amp; Tra cứu để hỏi thao tác hoặc tra cứu thông tin theo vai
          trò.
        </p>
      ) : (
        <>
          <div
            ref={conversation}
            role="log"
            aria-label={`Hội thoại: ${heading}`}
            className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-slate-50 p-3"
          >
            {!messages.length && (
              <div className="max-w-2xl rounded-xl border border-slate-200 bg-white p-4 text-sm">
                <p className="m-0">
                  {mode === "help"
                    ? "Bạn cần hỏi hướng dẫn thao tác hay tra cứu thông tin gì trên hệ thống?"
                    : "Nhập tên, mã hoặc quy cách sản phẩm. Kết quả được lấy từ danh mục bạn có quyền xem."}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {examples.map((example) => (
                    <button
                      key={example}
                      type="button"
                      className="secondary !px-2 !py-1 !text-sm"
                      onClick={() => {
                        setDraft(example);
                        input.current?.focus();
                      }}
                    >
                      {example}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((message) => (
              <article
                key={message.id}
                className={`w-fit max-w-[95%] break-words rounded-xl px-4 py-3 text-sm sm:max-w-[85%] ${message.author === "user" ? "ml-auto bg-teal-100" : "border border-slate-200 bg-white"}`}
              >
                <span className="block text-xs font-semibold text-slate-600">
                  {message.author === "user" ? "Bạn" : "Trợ lý"}
                </span>
                <p className="mb-0 mt-1 whitespace-pre-wrap">{message.text}</p>
                {message.warnings && message.warnings.length > 0 && (
                  <div className="mt-2 space-y-1 rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-900">
                    {message.warnings.map((warning, index) => (
                      <p key={index} className="m-0">
                        {warning}
                      </p>
                    ))}
                  </div>
                )}
                {message.products && (
                  <ul className="mt-3 space-y-2 p-0">
                    {message.products.map((product) => {
                      const price = formatPrice(product.price);
                      return (
                        <li
                          key={product.id}
                          className="list-none rounded-lg border border-slate-200 p-3"
                        >
                          <strong>{product.name}</strong>
                          <p className="m-0 text-xs text-slate-600">
                            Mã {product.code} · Tồn kho {product.quantity}{" "}
                            {product.unit}
                            {price ? ` · Giá ${price}` : ""}
                          </p>
                          {product.description && (
                            <p className="mb-0 mt-1 text-xs">
                              {product.description.length > 160
                                ? `${product.description.slice(0, 160)}…`
                                : product.description}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
                {message.choices && (
                  <div className="mt-3 grid gap-2" aria-label="Chọn hồ sơ">
                    {message.choices.map((choice) => (
                      <button
                        key={choice.id}
                        type="button"
                        disabled={!!pending}
                        className="secondary text-left !whitespace-normal"
                        onClick={() =>
                          void ask(
                            `${message.action === "next" ? "Bước tiếp theo của hồ sơ" : "Trạng thái hồ sơ"} ${choice.id}`,
                            "help",
                          )
                        }
                      >
                        <strong>{choice.title}</strong>
                        <span className="block text-xs font-normal">
                          {choice.date ? `${choice.date} · ` : ""}Mã {choice.id}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                {message.link && (
                  <Link
                    className="mt-2 inline-block font-semibold"
                    to={message.link.to}
                    onClick={(event) => {
                      if (
                        !event.metaKey &&
                        !event.ctrlKey &&
                        !event.shiftKey &&
                        !event.altKey
                      )
                        onNavigate();
                    }}
                  >
                    {message.link.label} →
                  </Link>
                )}
              </article>
            ))}
            {pending === mode && (
              <p role="status" className="m-0 text-sm text-slate-600">
                {mode === "products"
                  ? "Đang tìm trong danh mục…"
                  : "Đang tra cứu hồ sơ…"}
              </p>
            )}
          </div>
          <form
            className="flex shrink-0 flex-wrap gap-2 border-t border-slate-200 p-3"
            onSubmit={submit}
          >
            {mode === "products" && (
              <label className="flex w-full items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={stockOnly}
                  onChange={(event) => setStockOnly(event.target.checked)}
                />
                Chỉ hiện sản phẩm còn hàng
              </label>
            )}
            <label className="sr-only" htmlFor="assistant-question">
              Câu hỏi
            </label>
            <input
              ref={input}
              id="assistant-question"
              className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-base"
              placeholder={
                mode === "help"
                  ? "Hỏi thao tác hoặc tra cứu hồ sơ, eKYC, bác sĩ…"
                  : "Nhập tên hoặc mã sản phẩm…"
              }
              value={draft}
              maxLength={500}
              onChange={(event) => setDraft(event.target.value)}
            />
            <button
              type="submit"
              disabled={!!pending || !draft.trim()}
              className="inline-flex items-center gap-2"
            >
              <Send size={16} aria-hidden /> Gửi
            </button>
          </form>
        </>
      )}
    </section>
  );
}
