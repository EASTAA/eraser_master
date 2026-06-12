import axios from 'axios'

export const api = axios.create({
  baseURL: '/api',
})

export async function uploadVideo(file) {
  const form = new FormData()
  form.append('file', file)
  const { data } = await api.post('/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return data
}

export async function startErasure({ vid, mode, box }) {
  const { data } = await api.post('/erase', { vid, mode, box })
  return data
}

export async function getStatus({ task_id, vid }) {
  const { data } = await api.get('/status', { params: { task_id, vid } })
  return data
}

