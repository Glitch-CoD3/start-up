import { Bot, MessageCircle, Send, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import './RagChatWidget.css'

const API_URL = import.meta.env.VITE_RAG_API_URL || '/api/rag'
const WELCOME_MESSAGE = 'Hi! Ask me anything, and I’ll do my best to help.'

export default function RagChatWidget() {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([{ role: 'assistant', content: WELCOME_MESSAGE }])
  const [draft, setDraft] = useState('')
  const [sessionId, setSessionId] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef(null)
  const messagesRef = useRef(null)

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  useEffect(() => {
    if (open && messagesRef.current) {
      messagesRef.current.scrollTop = messagesRef.current.scrollHeight
    }
  }, [messages, open, sending])

  useEffect(() => {
    if (!open) return undefined

    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }

    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [open])

  const sendMessage = async (value, { addUserMessage = true } = {}) => {
    const message = value.trim()
    if (!message || sending) return

    setError('')
    setDraft('')
    if (addUserMessage) {
      setMessages((current) => [...current, { role: 'user', content: message }])
    }
    setSending(true)

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          ...(sessionId ? { sessionId } : {}),
        }),
      })
      const responseText = await response.text()
      if ([502, 503, 504].includes(response.status)) {
        throw new Error(
          `The RAG backend is unavailable (HTTP ${response.status}). Start the Ragsystem server and try again.`,
        )
      }

      let payload
      try {
        payload = JSON.parse(responseText)
      } catch {
        throw new Error(`The chat service returned an invalid response (HTTP ${response.status}).`)
      }

      if (!response.ok) {
        throw new Error(payload.error || `The chat service returned HTTP ${response.status}.`)
      }
      if (typeof payload.assistant !== 'string' || !payload.assistant.trim()) {
        throw new Error('The chat service response is missing an assistant message.')
      }

      if (typeof payload.sessionId === 'string') setSessionId(payload.sessionId)
      setMessages((current) => [...current, {
        role: 'assistant',
        content: payload.assistant,
        products: Array.isArray(payload.products) ? payload.products : [],
        relatedProducts: Array.isArray(payload.relatedProducts) ? payload.relatedProducts : [],
        categories: Array.isArray(payload.categories) ? payload.categories : [],
      }])
    } catch (cause) {
      console.error('Could not send a message to the RAG assistant.', cause)
      setError(cause.message || 'The assistant could not respond. Please try again.')
    } finally {
      setSending(false)
      inputRef.current?.focus()
    }
  }

  const submit = (event) => {
    event.preventDefault()
    sendMessage(draft)
  }

  const retryLastMessage = () => {
    const lastUserMessage = [...messages].reverse().find((message) => message.role === 'user')
    if (lastUserMessage) sendMessage(lastUserMessage.content, { addUserMessage: false })
  }

  return (
    <div className="rag-chat">
      {open && (
        <section id="rag-chat-dialog" className="rag-chat__panel" role="dialog" aria-modal="false" aria-labelledby="rag-chat-title">
          <header className="rag-chat__header">
            <div className="rag-chat__identity">
              <span className="rag-chat__avatar"><Bot size={19} aria-hidden="true" /></span>
              <span>
                <strong id="rag-chat-title">Ask us anything</strong>
                <small>Store assistant</small>
              </span>
            </div>
            <button className="rag-chat__close" type="button" onClick={() => setOpen(false)} aria-label="Close chat">
              <X size={19} />
            </button>
          </header>

          <div className="rag-chat__messages" ref={messagesRef} aria-live="polite" aria-relevant="additions text">
            {messages.map((message, index) => (
              <div className={`rag-chat__entry rag-chat__entry--${message.role}`} key={`${message.role}-${index}`}>
                <div className={`rag-chat__message rag-chat__message--${message.role}`}>
                  {message.content}
                </div>
                {message.role === 'assistant' && message.categories?.length > 0 && (
                  <div className="rag-chat__catalog">
                    <div className="rag-chat__category-links" aria-label="Matching product categories">
                      {message.categories.map((category) => (
                        <Link
                          key={category.slug}
                          to={`/shop?category=${encodeURIComponent(category.slug)}`}
                          onClick={() => setOpen(false)}
                        >
                          Browse {category.name}
                        </Link>
                      ))}
                    </div>
                    {message.products?.length > 0 && (
                      <>
                        <strong className="rag-chat__results-heading">Matching products</strong>
                        {message.products.map((product) => (
                          <Link
                            className="rag-chat__product"
                            key={product.id}
                            to={product.slug ? `/product/${encodeURIComponent(product.slug)}` : '/shop'}
                            onClick={() => setOpen(false)}
                          >
                            <span className="rag-chat__product-name">{product.name}</span>
                            <span className="rag-chat__product-meta">
                              {product.category}{product.brand ? ` · ${product.brand}` : ''}
                            </span>
                            <span className="rag-chat__product-meta">
                              BDT {Number(product.price).toLocaleString('en-BD')} · {product.stock > 0 ? 'In stock' : 'Out of stock'}
                            </span>
                          </Link>
                        ))}
                      </>
                    )}
                    {message.relatedProducts?.length > 0 && (
                      <>
                        <strong className="rag-chat__results-heading">Related in-stock picks</strong>
                        {message.relatedProducts.map((product) => (
                          <Link
                            className="rag-chat__product"
                            key={product.id}
                            to={product.slug ? `/product/${encodeURIComponent(product.slug)}` : '/shop'}
                            onClick={() => setOpen(false)}
                          >
                            <span className="rag-chat__product-name">{product.name}</span>
                            <span className="rag-chat__product-meta">
                              {product.category}{product.brand ? ` · ${product.brand}` : ''}
                            </span>
                            <span className="rag-chat__product-meta">BDT {Number(product.price).toLocaleString('en-BD')}</span>
                          </Link>
                        ))}
                      </>
                    )}
                  </div>
                )}
              </div>
            ))}
            {sending && <div className="rag-chat__message rag-chat__message--assistant rag-chat__typing" role="status">Thinking…</div>}
          </div>

          {error && (
            <div className="rag-chat__error" role="alert">
              <span>{error}</span>
              <button type="button" onClick={retryLastMessage} disabled={sending}>Retry</button>
            </div>
          )}

          <form className="rag-chat__form" onSubmit={submit}>
            <label className="rag-chat__sr-only" htmlFor="rag-chat-input">Your message</label>
            <textarea
              id="rag-chat-input"
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Type your question…"
              rows={1}
              maxLength={4000}
              disabled={sending}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  submit(event)
                }
              }}
            />
            <button className="rag-chat__send" type="submit" disabled={sending || !draft.trim()} aria-label="Send message">
              <Send size={17} />
            </button>
          </form>
          <p className="rag-chat__caption">AI answers may not always be accurate.</p>
        </section>
      )}

      <button
        className={`rag-chat__launcher${open ? ' rag-chat__launcher--open' : ''}`}
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-label={open ? 'Close chat assistant' : 'Open chat assistant'}
        aria-expanded={open}
        aria-controls="rag-chat-dialog"
      >
        {open ? <X size={22} /> : <MessageCircle size={22} />}
        <span>{open ? 'Close' : 'Chat with us'}</span>
      </button>
    </div>
  )
}
