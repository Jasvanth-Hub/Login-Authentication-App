import React from 'react'
import "./Login.css"
import {Typography,Button} from "@mui/material"
import {Link} from "react-router-dom"
import { useDispatch } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { googleAuthUser, loginUser } from '../../Actions/User'
import { useNotification } from '../Notification/NotificationContext'
import { getNotificationSeverity, validateEmail, validatePassword } from '../../utils/userValidation'
import GoogleSignInButton from '../GoogleSignInButton/GoogleSignInButton'


const Login = () => {

  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const dispatch = useDispatch()
  const { notify } = useNotification()
  const navigate = useNavigate()

  const loginHandler = async (e) => {
    e.preventDefault()
    if (isSubmitting) return
    const validationMessage = validateEmail(email) || validatePassword(password)
    if (validationMessage) {
      notify(validationMessage, 'warning')
      return
    }
    setIsSubmitting(true)
    try {
      const result = await dispatch(loginUser(email, password))
      notify(result.message, getNotificationSeverity(result))
    } finally {
      setIsSubmitting(false)
    }
  }

  const googleLoginHandler = async (credential) => {
    if (isSubmitting) return { success: false, message: 'An authentication request is already in progress.' }
    setIsSubmitting(true)
    try {
      const result = await dispatch(googleAuthUser(credential))
      if (result.success) {
        notify(result.message, 'success')
        navigate('/')
      }
      return result
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className='login'>
      
      <form action="" className='loginForm' noValidate onSubmit={loginHandler}>
        <Typography variant='h4' style={{padding:"2vmax"}}>Login</Typography>

        <input type="text" inputMode="email" autoComplete="email" placeholder='Email' required value={email}  onChange={(e) => setEmail(e.target.value)} />

        <input type="password" placeholder='Password' required value={password}  onChange={(e) => setPassword(e.target.value)} />

        <Link to="/forgotpassword">
          <Typography  >Forgot Password?</Typography>
        </Link>

        <Button type='submit' disabled={isSubmitting} >Login</Button>

        <GoogleSignInButton mode="signin" onCredential={googleLoginHandler} disabled={isSubmitting} />

        <Link to="/register">
          <Typography>Don't have an account? Register</Typography>
        </Link>
      </form>
    </div>
  )
}

export default Login
