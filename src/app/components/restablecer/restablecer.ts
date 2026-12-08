import { Component, ChangeDetectorRef, ChangeDetectionStrategy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { PasswordModule } from 'primeng/password';
import { SupabaseService } from '../../services/supabase.service';

export const LARGO_MINIMO_CONTRASENA = 8;

/** Qué le falta a la contraseña nueva, en palabras; null si sirve. */
export function problemaDeContrasena(nueva: string, repetida: string): string | null {
  if (!nueva) return 'Escribe la contraseña nueva.';
  if (nueva.length < LARGO_MINIMO_CONTRASENA) return `Usa al menos ${LARGO_MINIMO_CONTRASENA} caracteres.`;
  if (nueva !== repetida) return 'Las dos contraseñas no son iguales.';
  return null;
}

/** Los rechazos de Supabase Auth, en palabras. */
export function mensajeDeErrorAuth(error: { code?: string; status?: number; message?: string } | null | undefined): string {
  switch (error?.code) {
    case 'same_password': return 'La contraseña nueva tiene que ser distinta de la anterior.';
    case 'weak_password': return 'Esa contraseña es muy fácil de adivinar. Prueba con una más larga.';
    case 'session_not_found':
    case 'session_expired':
    case 'refresh_token_not_found': return 'El enlace ya venció. Pide uno nuevo desde "¿Olvidaste tu contraseña?".';
    case 'email_address_not_authorized': return 'La app todavía no puede enviar correos. Pide al administrador que te ayude con tu contraseña.';
    case 'email_address_invalid': return 'Ese correo no puede recibir mensajes. Revisa que esté bien escrito.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit': return 'Se pidieron demasiados enlaces seguidos. Espera unos minutos e inténtalo de nuevo.';
  }
  if (!error?.status || error.status >= 500) return 'No hay conexión con el servidor. Inténtalo de nuevo.';
  return 'No se pudo completar. Inténtalo de nuevo.';
}

/**
 * A esta pantalla lleva el enlace del correo "¿Olvidaste tu contraseña?". El
 * enlace trae una sesión de un solo uso; con ella se elige la contraseña nueva.
 */
@Component({
  selector: 'app-restablecer',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, ButtonModule, PasswordModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './restablecer.html'
})
export class RestablecerComponent implements OnInit {
  estado: 'verificando' | 'listo' | 'sin_enlace' | 'cambiada' = 'verificando';
  correo = '';
  nueva = '';
  repetida = '';
  guardando = false;
  mensajeError = '';
  readonly largoMinimo = LARGO_MINIMO_CONTRASENA;

  constructor(
    private supabase: SupabaseService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  async ngOnInit() {
    // getSession espera a que Supabase lea la sesión que trae el enlace.
    const { data } = await this.supabase.obtenerSesion();
    const usuario = data.session?.user;
    this.estado = usuario ? 'listo' : 'sin_enlace';
    this.correo = usuario?.email ?? '';
    this.cdr.markForCheck();
  }

  async guardar() {
    const problema = problemaDeContrasena(this.nueva, this.repetida);
    if (problema) {
      this.mensajeError = problema;
      this.cdr.markForCheck();
      return;
    }
    this.guardando = true;
    this.mensajeError = '';
    this.cdr.markForCheck();
    try {
      await this.supabase.cambiarContrasena(this.nueva);
      this.estado = 'cambiada';
      this.nueva = this.repetida = '';
    } catch (e: any) {
      this.mensajeError = mensajeDeErrorAuth(e);
    } finally {
      this.guardando = false;
      this.cdr.markForCheck();
    }
  }

  entrar() {
    this.router.navigate(['/']);
  }
}
