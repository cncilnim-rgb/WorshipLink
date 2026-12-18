/* Colour themes for the app's own screens (17.7): Dark (as before), Grey, Red, Blue, Light. Chosen per device
   (localStorage 'cm-theme'). Loaded in <head>, before the page is drawn. What the projector, TVs and the stage
   window show is not themed. Kept simple (ES2017) because the phone remote loads it too. */
(function () {
  'use strict';
  var LIST = [
    { id: 'dark', name: 'Dark', bar: '#0d0f12', dot: '#e2b04a', bg: '#1a1d23' },
    { id: 'grey', name: 'Grey', bar: '#3a3b3d', dot: '#d9dadd', bg: '#444547' },
    { id: 'red', name: 'Red', bar: '#171011', dot: '#f0616d', bg: '#20171a' },
    { id: 'blue', name: 'Blue', bar: '#0e1420', dot: '#4c8dff', bg: '#131c2c' },
    { id: 'light', name: 'Light', bar: '#e9eff8', dot: '#2563eb', bg: '#f6f9fd' }
  ];
  function find(id) { for (var i = 0; i < LIST.length; i++) if (LIST[i].id === id) return LIST[i]; return LIST[0]; }
  function get() { try { return find(localStorage.getItem('cm-theme')).id; } catch (e) { return 'dark'; } }
  function apply(id) {
    var t = find(id), root = document.documentElement;
    if (t.id === 'dark') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', t.id);
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', t.bar);
    var picks = document.querySelectorAll('[data-theme-pick]');
    for (var i = 0; i < picks.length; i++) { var on = picks[i].getAttribute('data-theme-pick') === t.id; picks[i].classList.toggle('on', on); picks[i].setAttribute('aria-pressed', on ? 'true' : 'false'); }
    return t;
  }
  function set(id) { var t = apply(id); try { localStorage.setItem('cm-theme', t.id); } catch (e) { /* ignore */ } return t; }
  function next() { var cur = get(), i = 0; for (var k = 0; k < LIST.length; k++) if (LIST[k].id === cur) i = k; return set(LIST[(i + 1) % LIST.length].id); }
  // The picker: any element with id "themePicker" is filled with one button per theme.
  function fill() {
    var box = document.getElementById('themePicker');
    if (box && !box.firstChild) {
      box.innerHTML = LIST.map(function (t) {
        return '<button type="button" class="theme-pick" data-theme-pick="' + t.id + '" title="' + t.name + ' theme"><i style="background:' + t.bg + '"><b style="background:' + t.dot + '"></b></i>' + t.name + '</button>';
      }).join('');
    }
    apply(get());
  }
  apply(get());
  document.addEventListener('DOMContentLoaded', fill);
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-theme-pick]') : null;
    if (b) { e.preventDefault(); set(b.getAttribute('data-theme-pick')); }
  });
  // another window of the app on this device changed the theme
  window.addEventListener('storage', function (e) { if (e.key === 'cm-theme') apply(get()); });
  window.CMTheme = { list: LIST, get: get, set: set, next: next };
})();
