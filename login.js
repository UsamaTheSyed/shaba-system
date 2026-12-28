const toggle = document.querySelector('#toggle')
const password = document.querySelector('#password')
toggle.hidden = false
toggle.addEventListener('click', () => {
  const reveal = password.type === 'password'
  password.type = reveal ? 'text' : 'password'
  toggle.textContent = reveal ? 'Hide' : 'Show'
  toggle.setAttribute('aria-label', reveal ? 'Hide password' : 'Show password')
})
