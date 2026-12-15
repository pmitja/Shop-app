import {createApp} from '../server/main.ts'

// Every cloud request is remote, even when the platform proxy uses loopback.
export default createApp(true)
