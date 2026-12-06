import { Avatar, Button,Typography } from '@mui/material'
import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useDispatch } from'react-redux'
import { googleAuthUser, registerUser } from '../../Actions/User'
import { useNotification } from '../Notification/NotificationContext'
import { getNotificationSeverity, validateEmail, validateName, validatePassword } from '../../utils/userValidation'
import GoogleSignInButton from '../GoogleSignInButton/GoogleSignInButton'
import "./Register.css"


const Register = () => {
    
    const [name,setName] = useState("")
    const [email,setEmail] = useState("")
    const [password,setPassword] = useState("")
    const [avatar,setAvatar] = useState("")
    const [isSubmitting,setIsSubmitting] = useState(false)
    
    const dispatch = useDispatch()
    const { notify } = useNotification()
    const navigate = useNavigate()

    const handleImageChange = (e)=>{
        const file = e.target.files[0]
        
        const Reader = new FileReader()
        Reader.readAsDataURL(file)
        
        Reader.onloadend = ()=>{
            if(Reader.readyState === 2){
                setAvatar(Reader.result)
            }
        }
    }

    const submitHandler = async (e) => {
        e.preventDefault()
        if (isSubmitting) return
        const validationMessage = validateName(name) || validateEmail(email) || validatePassword(password)
        if (validationMessage) {
            notify(validationMessage, 'warning')
            return
        }
        const avatarInput = e.currentTarget.querySelector('input[type="file"]')
        if (!avatarInput || !avatarInput.files || avatarInput.files.length === 0) {
            notify('Please select an avatar image.', 'warning')
            return
        }
        if (!avatar) {
            notify('Avatar image is still loading. Please try again in a moment.', 'warning')
            return
        }
        setIsSubmitting(true)
        try {
            const result = await dispatch(registerUser(name, email, password, avatar))
            notify(result.message, getNotificationSeverity(result))
        } finally {
            setIsSubmitting(false)
        }
    }

    const googleRegisterHandler = async (credential) => {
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
    <div className='register'>
        <form action="" className='registerForm' noValidate onSubmit={submitHandler} >
            <Typography variant='h4' style={{padding:"2vmax"}}>Register</Typography>

            <Avatar src={avatar} alt='user' sx={{height:"10vmax",width:"10vmax"}} />

            <input type="file" accept='image/*' required  onChange={handleImageChange} />

            <input type="text" placeholder='Name'className='registerInputs'  required value={name}  onChange={(e) => setName(e.target.value)} />

            <input type="text" inputMode="email" autoComplete="email" placeholder='Email'className='registerInputs'  required value={email}  onChange={(e) => setEmail(e.target.value)} />

            <input type="password" placeholder='Password'className='registerInputs'  required value={password}  onChange={(e) => setPassword(e.target.value)} />

            <Link to="/">
                <Typography>Already Registered? Login Now </Typography>
            </Link>

            <Button type='submit' disabled={isSubmitting} >Register</Button>

            <GoogleSignInButton mode="signup" onCredential={googleRegisterHandler} disabled={isSubmitting} />
        </form>
    </div>
  )
}

export default Register
