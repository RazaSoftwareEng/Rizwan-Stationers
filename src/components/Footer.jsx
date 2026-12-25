import { Link } from "react-router-dom";
import { shop } from "../data/shop.js";
import { useCatalog } from "../catalog.jsx";
import Icon from "./Icon.jsx";
import { ordersEnabled } from "../orders.js";

export default function Footer() {
  const { categories } = useCatalog();
  return (
    <footer className="footer">
      <div className="container footer__grid">
        <div className="footer__brand">
          <img src="/seal.png" alt="" width="72" height="72" />
          <p className="footer__name">Rizwan Stationer</p>
          <p className="footer__tag">Stationery &amp; Fine Writing · Est. 1995</p>
          <p className="footer__about">
            School, office and fine writing supplies — chosen with care, served with a smile.
          </p>
        </div>
        <div>
          <p className="footer__title">Shop</p>
          <ul className="footer__list">
            <li>
              <Link to="/shop">Shop all</Link>
            </li>
            {categories.slice(0, 6).map((c) => (
              <li key={c.id}>
                <Link to={`/shop?cat=${c.id}`}>{c.name}</Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="footer__title">Company</p>
          <ul className="footer__list">
            <li><Link to="/about">About Us</Link></li>
            <li><Link to="/blog">Blog</Link></li>
            <li><Link to="/contact">Contact</Link></li>
            <li><Link to="/cart">Cart</Link></li>
            {ordersEnabled && <li><Link to="/track">Track Order</Link></li>}
            <li><Link to="/orders">My Orders</Link></li>
          </ul>
        </div>
        <div>
          <p className="footer__title">Visit us</p>
          <ul className="footer__list footer__list--icons">
            <li><Icon name="pin" />{shop.address}</li>
            <li><Icon name="clock" />{shop.hours}</li>
            <li>
              <Icon name="phone" />
              <a href={`tel:${shop.phone.replace(/\s/g, "")}`}>{shop.phone}</a>
            </li>
            <li>
              <Icon name="mail" />
              <a href={`mailto:${shop.email}`}>{shop.email}</a>
            </li>
          </ul>
        </div>
      </div>
      <div className="container footer__bottom">
        <span>© {new Date().getFullYear()} Rizwan Stationer. All rights reserved. · Made in Lahore</span>
        <a
          className="footer__credit"
          href="https://www.nextvision-technologies.com/"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Powered by Next Vision Technologies (opens in a new tab)"
        >
          <span className="footer__credit-label">Powered by</span>
          <svg className="footer__credit-logo" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <defs>
              <linearGradient id="nvt-grad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#8b5cf6" />
                <stop offset="1" stopColor="#ec4899" />
              </linearGradient>
            </defs>
            <path d="M4 21V3h3.6l8.8 11.6V3H20v18h-3.6L7.6 9.4V21z" fill="url(#nvt-grad)" />
          </svg>
          <span className="footer__credit-name">Next Vision Technologies</span>
        </a>
      </div>
    </footer>
  );
}
