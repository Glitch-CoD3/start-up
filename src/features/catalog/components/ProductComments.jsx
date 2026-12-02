import { MessageCircle, Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { useAuth } from '../../../app/providers'
import { addProductComment, getProductComments, replyToProductComment } from '../api'

function formatCommentDate(value) {
  return new Intl.DateTimeFormat('en-BD', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

export default function ProductComments({ productId }) {
  const { profile } = useAuth()
  const [comments, setComments] = useState([])
  const [authorName, setAuthorName] = useState('')
  const [commentBody, setCommentBody] = useState('')
  const [replyBodies, setReplyBodies] = useState({})
  const [loading, setLoading] = useState(true)
  const [savingComment, setSavingComment] = useState(false)
  const [savingReply, setSavingReply] = useState(false)
  const [error, setError] = useState('')
  const isAdmin = profile?.user_roles?.role_name === 'admin'

  const refreshComments = async () => {
    setError('')
    try {
      setComments(await getProductComments(productId))
    } catch (cause) {
      console.error('Could not load product comments.', cause)
      setError(cause.message || 'Comments could not be loaded.')
    }
  }

  useEffect(() => {
    let active = true
    getProductComments(productId)
      .then((data) => {
        if (active) setComments(data)
      })
      .catch((cause) => {
        console.error('Could not load product comments.', cause)
        if (active) setError(cause.message || 'Comments could not be loaded.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [productId])

  const submitComment = async (event) => {
    event.preventDefault()
    setSavingComment(true)
    setError('')
    try {
      await addProductComment(productId, authorName, commentBody)
      setCommentBody('')
      toast.success('Comment posted.')
      await refreshComments()
    } catch (cause) {
      console.error('Could not post product comment.', cause)
      setError(cause.message || 'Your comment could not be posted.')
    } finally {
      setSavingComment(false)
    }
  }

  const submitReply = async (event, commentId) => {
    event.preventDefault()
    setSavingReply(true)
    setError('')
    try {
      await replyToProductComment(commentId, replyBodies[commentId] ?? '')
      setReplyBodies((current) => ({ ...current, [commentId]: '' }))
      toast.success('Reply posted.')
      await refreshComments()
    } catch (cause) {
      console.error('Could not post admin reply to product comment.', cause)
      setError(cause.message || 'Your reply could not be posted.')
    } finally {
      setSavingReply(false)
    }
  }

  return (
    <section className="product-comments" aria-labelledby="product-comments-heading">
      <header className="product-comments__heading">
        <div>
          <span className="eyebrow">From the community</span>
          <h2 id="product-comments-heading">Comments</h2>
        </div>
        <span className="product-comments__count">{comments.length}</span>
      </header>

      <form className="product-comments__form" onSubmit={submitComment}>
        <label className="product-comments__field">
          <span>Your name</span>
          <input
            required
            maxLength={80}
            value={authorName}
            onChange={(event) => setAuthorName(event.target.value)}
            placeholder="Name shown with your comment"
          />
        </label>
        <label className="product-comments__field">
          <span>Your comment</span>
          <textarea
            required
            maxLength={2000}
            rows={3}
            value={commentBody}
            onChange={(event) => setCommentBody(event.target.value)}
            placeholder="Share your thoughts about this product…"
          />
        </label>
        <button className="button button--dark product-comments__submit" type="submit" disabled={savingComment}>
          <MessageCircle size={15} />
          {savingComment ? 'Posting…' : 'Post comment'}
        </button>
      </form>

      {error && <div className="notice notice--error" role="alert">{error}</div>}
      {loading ? (
        <p className="product-comments__empty" role="status">Loading comments…</p>
      ) : comments.length ? (
        <div className="product-comments__list">
          {comments.map((comment) => (
            <article className="product-comment" key={comment.id}>
              <header className="product-comment__meta">
                <strong>{comment.author_name}</strong>
                <time dateTime={comment.created_at}>{formatCommentDate(comment.created_at)}</time>
              </header>
              <p className="product-comment__body">{comment.body}</p>

              {comment.replies.map((reply) => (
                <div className="product-comment__reply" key={reply.id}>
                  <header className="product-comment__meta">
                    <strong>Store Support</strong>
                    <time dateTime={reply.created_at}>{formatCommentDate(reply.created_at)}</time>
                  </header>
                  <p className="product-comment__body">{reply.body}</p>
                </div>
              ))}

              {isAdmin && (
                <form className="product-comment__reply-form" onSubmit={(event) => submitReply(event, comment.id)}>
                  <label className="product-comments__field">
                    <span>Reply publicly as Store Support</span>
                    <textarea
                      required
                      maxLength={2000}
                      rows={2}
                      value={replyBodies[comment.id] ?? ''}
                      onChange={(event) => setReplyBodies((current) => ({
                        ...current,
                        [comment.id]: event.target.value,
                      }))}
                      placeholder="Write a reply…"
                    />
                  </label>
                  <button className="button button--outline product-comments__reply-submit" type="submit" disabled={savingReply}>
                    <Send size={14} />
                    {savingReply ? 'Sending…' : 'Reply'}
                  </button>
                </form>
              )}
            </article>
          ))}
        </div>
      ) : (
        <p className="product-comments__empty">No comments yet. Be the first to share your thoughts.</p>
      )}
    </section>
  )
}
