export function BookCoverPlate({ book }) {
  return (
    <div className="book-plate">
      <div className="book-plate-top">
        <span className="mono">{book.call_number}</span>
        <span className="mono">{book.published_year}</span>
      </div>
      <div className="book-plate-title">{book.title}</div>
      <div className="book-plate-foot">
        <span>{book.author}</span>
        <span className="mono">{book.pages}p</span>
      </div>
    </div>
  );
}
