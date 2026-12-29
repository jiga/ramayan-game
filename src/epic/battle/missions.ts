// The keyboard and pointer use the same hold and release gesture.
export const battleHelp = {
  tataka: 'Break the stones. Hold for the ruby. Aim by touch or arrow keys. Release the pointer or Space to fire.',
  yajna:
    'Stop the fireballs before they reach the altar. Aim by touch or arrow keys. Hold and release the pointer or Space.',
  parashurama: 'Hit the moving blue discs. Spare the sage. Aim by touch or arrow keys. Release the pointer or Space.',
  viradha:
    'Break Viradha’s hold with Lakshmana. Shoot the pit cover as he steps across it. Hold and release the pointer or Space.',
  kabandha: 'Use the swords to free both brothers from Kabandha. Hold each brother or Space. Release at the gold mark.',
  lavana:
    'Split the flying trees. Hold a full draw on Lavana before he reaches the trident. Release the pointer or Space.',
  khara:
    'Stop the advance. A charged shot hits a group. Aim by touch or arrow keys. Hold and release the pointer or Space.',
  sala: 'Aim at the gold notch with touch or the arrow keys. Hold the pointer or Space. Release when the ring fills.',
  vali: 'Spare Sugriva, who wears flowers. Aim at Vali by touch or arrow keys. Hold and release the pointer or Space.',
  grove:
    'Hold a wheel and release to dive. Break both wheels, then strike Aksha. Use Left or Right and Space for a keyboard.',
  angada:
    'Hold the side of the guard who rushes you. Use touch or the arrow keys. Hold and release Space or the screen to escape.',
  samudra:
    'Strike the wave crests, then turn toward the red shore. Aim by touch or arrow keys. Release the pointer or Space.',
  kumbhakarna:
    'Break the gold guards before he reaches you. Aim by touch or arrow keys. Hold and release the pointer or Space.',
  indrajit:
    'Find the golden flame among the illusions. Aim by touch or arrow keys. Hold and release the pointer or Space.',
  ravana:
    'Break the wheels and repel the volley. Aim by touch or arrow keys. Hold the pointer or Space for the final shot.',
}

export type BattleId = keyof typeof battleHelp
