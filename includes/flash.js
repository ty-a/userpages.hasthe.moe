/**
 * One-time messages kept in the session until a page shows them.
 *
 * req.flash(type, message) stores a message, where type is a Bootstrap colour.
 * Passport also calls it for failureFlash, with the type "error".
 */
export default function flash(req, res, next) {
  req.flash = (type, message) => {
    (req.session.flash ??= []).push({ type: type === 'error' ? 'danger' : type, message });
  };

  // called by the layout
  res.locals.takeMessages = () => {
    const messages = req.session?.flash ?? [];
    if (messages.length > 0) {
      delete req.session.flash;
    }
    return messages;
  };
  next();
}
