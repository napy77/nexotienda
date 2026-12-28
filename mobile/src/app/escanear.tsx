import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Camera, ScanBarcode } from 'lucide-react-native';
import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { TownSearchHit } from '@compartido/nexopos/types';
import { EnElPueblo } from '@/components/EnElPueblo';
import { Aviso, Boton, Cargando } from '@/components/ui';
import { api } from '@/lib/api';
import { c } from '@/lib/estilo';

type Paso =
  | { tipo: 'leyendo' }
  | { tipo: 'buscando' }
  | { tipo: 'fallo'; codigo: string }
  | { tipo: 'nada'; codigo: string }
  | { tipo: 'varios'; hits: TownSearchHit[] };

/** Los códigos que traen los productos de góndola. */
const TIPOS = ['ean13', 'ean8', 'upc_a', 'upc_e'] as const;

/**
 * El lector. Desde una tienda busca en esa tienda y abre la ficha; desde el pueblo dice
 * quién lo tiene.
 *
 * El número también se puede escribir: hay etiquetas rotas, y quien no quiere dar la cámara
 * tiene que poder usarlo igual.
 */
export default function Escanear() {
  const router = useRouter();
  const { slug, pueblo, nombre } = useLocalSearchParams<{
    slug?: string;
    pueblo?: string;
    nombre: string;
  }>();
  const [permiso, pedirPermiso] = useCameraPermissions();
  const [paso, setPaso] = useState<Paso>({ tipo: 'leyendo' });
  const [texto, setTexto] = useState('');
  // La cámara avisa varias veces por segundo con el mismo código a la vista.
  const ocupado = useRef(false);

  async function buscar(codigo: string) {
    if (ocupado.current) return;
    ocupado.current = true;
    setPaso({ tipo: 'buscando' });
    try {
      if (slug) {
        const { items } = await api.listProducts(slug, { ean: codigo, limit: 1 });
        if (items.length === 0) return setPaso({ tipo: 'nada', codigo });
        router.replace({ pathname: '/s/[slug]/producto/[id]', params: { slug, id: items[0].id } });
        return;
      }
      const { hits } = await api.searchTownByEan(pueblo!, codigo);
      setPaso(hits.length ? { tipo: 'varios', hits } : { tipo: 'nada', codigo });
    } catch {
      setPaso({ tipo: 'fallo', codigo });
    }
  }

  function otraVez() {
    ocupado.current = false;
    setTexto('');
    setPaso({ tipo: 'leyendo' });
  }

  if (paso.tipo === 'buscando') return <Cargando />;

  if (paso.tipo !== 'leyendo') {
    return (
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
        {paso.tipo === 'varios' ? (
          <EnElPueblo hits={paso.hits} pueblo={nombre} alAbrir={() => router.canGoBack() && router.back()} />
        ) : paso.tipo === 'fallo' ? (
          <Aviso titulo="No pudimos buscarlo" texto="Fijate si tenés señal y probá de nuevo.">
            <Boton
              onPress={() => {
                ocupado.current = false;
                void buscar(paso.codigo);
              }}
            >
              Probar de nuevo
            </Boton>
          </Aviso>
        ) : (
          <Aviso
            titulo={`No lo encontramos cargado en ${nombre}`}
            texto={`Código ${paso.codigo}. ${
              slug
                ? 'Puede que lo tengan y no lo estén mostrando. Preguntales.'
                : 'Puede que algún comercio lo tenga y no lo esté mostrando. Probá preguntando directamente.'
            }`}
          />
        )}
        <Boton tono="blanco" icono={ScanBarcode} onPress={otraVez}>
          Escanear otro
        </Boton>
      </ScrollView>
    );
  }

  const valido = /^\d{6,14}$/.test(texto);
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <View style={s.visor}>
        {!permiso ? null : permiso.granted ? (
          <>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: [...TIPOS] }}
              onBarcodeScanned={({ data }) => {
                if (/^\d{6,14}$/.test(data)) void buscar(data);
              }}
            />
            <View pointerEvents="none" style={s.marco} />
            <Text style={s.ayuda}>Apuntá al código de barras</Text>
          </>
        ) : (
          <View style={{ padding: 32, gap: 16 }}>
            <Camera size={36} color={c.tenue} style={{ alignSelf: 'center' }} />
            <Text style={s.pedido}>
              Con la cámara leemos el código de barras del producto. No se guarda ninguna foto.
            </Text>
            <Boton
              onPress={() =>
                void (permiso.canAskAgain ? pedirPermiso() : Linking.openSettings()).catch(() => {})
              }
            >
              {permiso.canAskAgain ? 'Usar la cámara' : 'Abrir los ajustes del teléfono'}
            </Boton>
          </View>
        )}
      </View>
      <View style={s.aMano}>
        <TextInput
          value={texto}
          onChangeText={(v) => setTexto(v.replace(/\D/g, ''))}
          onSubmitEditing={() => valido && void buscar(texto)}
          keyboardType="number-pad"
          maxLength={14}
          accessibilityLabel="Número del código de barras"
          placeholder="O escribí el número"
          placeholderTextColor={c.texto3}
          style={s.campo}
        />
        <Boton tono="negro" disabled={!valido} onPress={() => void buscar(texto)}>
          Buscar
        </Boton>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  visor: { flex: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: c.negro },
  marco: { width: '78%', height: 150, borderRadius: 14, borderWidth: 3, borderColor: c.amarillo },
  ayuda: { marginTop: 16, color: c.blanco, fontSize: 15, fontWeight: '600' },
  pedido: { color: c.blanco, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  aMano: { flexDirection: 'row', gap: 8, padding: 16, paddingBottom: 32, backgroundColor: c.blanco },
  campo: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 16,
    color: c.negro,
  },
});
